import type { INestApplication } from "@nestjs/common";
import { MSG_INCIDENTE_EM_ANDAMENTO, type IncidentState } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { IncidentsService } from "../../src/incidents/incidents.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login, type LoggedIn } from "../helpers/login";

describe("incidentes: agenda e ferramentas de teste", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(app.get(PrismaService)));

  const auth = (l: LoggedIn) => ({ Authorization: `Bearer ${l.accessToken}` });
  const get = async (l: LoggedIn) =>
    (await request(server).get("/api/test/incident").set(auth(l))).body as IncidentState;

  describe("agenda no login", () => {
    it("qa_user e resilience_bug_user não têm próximos", async () => {
      for (const u of ["qa_user", "resilience_bug_user"]) {
        const l = await login(server, u);
        expect((await get(l)).proximos).toEqual([]);
      }
    });

    it("unstable_user tem próximos e devolve a seed no /me", async () => {
      const l = await login(server, "unstable_user", { seed: "inc-01" });
      const s = await get(l);
      expect(s.proximos.length).toBeGreaterThan(0);
      expect(s.atual).toBeNull();
      const me = await request(server).get("/api/auth/me").set(auth(l));
      expect(me.body.sessao.seed).toBe("inc-01");
    });

    it("a mesma seed dá os mesmos tipos e deslocamentos", async () => {
      const t0 = Date.now();
      const a = await login(server, "unstable_user", { seed: "inc-01" });
      const sa = await get(a);
      const t1 = Date.now();
      const b = await login(server, "unstable_user", { seed: "inc-01" });
      const sb = await get(b);
      expect(sb.proximos.map((p) => p.tipo)).toEqual(sa.proximos.map((p) => p.tipo));
      const offset = (p: { inicio: string }, base: number) => Date.parse(p.inicio) - base;
      sa.proximos.forEach((p, i) => {
        const q = sb.proximos[i]!;
        expect(Math.abs(offset(q, t1) - offset(p, t0))).toBeLessThan(2000);
      });
    });
  });

  describe("comandos", () => {
    let l: LoggedIn;
    beforeEach(async () => {
      l = await login(server, "qa_user");
    });

    it("dispara, recusa o segundo com 409, encerra e é idempotente", async () => {
      const r = await request(server)
        .post("/api/test/incident")
        .set(auth(l))
        .send({ tipo: "fora_do_ar", segundos: 5 });
      expect(r.status).toBe(201);
      expect(r.body).toMatchObject({ tipo: "fora_do_ar", origem: "comando", status: "em_andamento" });
      expect((await get(l)).atual?.id).toBe(r.body.id);

      const dup = await request(server).post("/api/test/incident").set(auth(l)).send({ tipo: "lentidao" });
      expect(dup.status).toBe(409);
      expect(dup.body.detail).toBe(MSG_INCIDENTE_EM_ANDAMENTO);

      expect((await request(server).delete("/api/test/incident").set(auth(l))).status).toBe(204);
      expect((await get(l)).atual).toBeNull();
      expect((await request(server).delete("/api/test/incident").set(auth(l))).status).toBe(204);
    });

    it("30 POSTs simultâneos: um 201 e 29 409, com um incidente só gravado", async () => {
      const rs = await Promise.all(
        Array.from({ length: 30 }, () =>
          request(server).post("/api/test/incident").set(auth(l)).send({ tipo: "fora_do_ar", segundos: 5 }),
        ),
      );
      expect(rs.map((r) => r.status).sort()).toEqual([201, ...Array<number>(29).fill(409)]);
      expect(await app.get(PrismaService).sessionIncident.count({ where: { sessionId: l.sessionId } })).toBe(
        1,
      );
    });

    it("manutenção com aviso: avisado, e o início vem depois do aviso", async () => {
      const r = await request(server)
        .post("/api/test/incident")
        .set(auth(l))
        .send({ tipo: "manutencao", aviso_segundos: 10 });
      expect(r.status).toBe(201);
      expect(r.body.status).toBe("avisado");
      expect(Date.parse(r.body.inicio) - Date.parse(r.body.aviso_em)).toBe(10_000);
    });

    it("manutenção encerrada ainda no aviso: início e fim no momento do encerramento", async () => {
      const r = await request(server)
        .post("/api/test/incident")
        .set(auth(l))
        .send({ tipo: "manutencao", aviso_segundos: 60 });
      expect((await request(server).delete("/api/test/incident").set(auth(l))).status).toBe(204);
      const row = await app
        .get(PrismaService)
        .sessionIncident.findUniqueOrThrow({ where: { id: r.body.id } });
      const dto = app.get(IncidentsService).toDto(row, new Date());
      expect(dto.status).toBe("encerrado");
      expect(Date.parse(dto.inicio)).toBeLessThan(Date.parse(r.body.inicio));
      expect(dto.inicio).toBe(dto.fim);
      expect(dto.fim).toBe(row.encerradoEm!.toISOString());
    });

    it("corpo inválido → 422; sem login → 401", async () => {
      const r = await request(server).post("/api/test/incident").set(auth(l)).send({ tipo: "nada" });
      expect(r.status).toBe(422);
      expect(r.body.errors[0].campo).toBe("tipo");
      for (const [m, p] of [
        ["post", "/api/test/incident"],
        ["get", "/api/test/incident"],
        ["delete", "/api/test/incident"],
        ["delete", "/api/test/incident/surpresas"],
      ] as const) {
        expect((await request(server)[m](p)).status).toBe(401);
      }
    });

    const insertRow = (
      sessionId: string,
      origem: "comando" | "surpresa",
      inicioOffsetMs: number,
      duracaoMs: number,
    ) => {
      const inicio = new Date(Date.now() + inicioOffsetMs);
      return app.get(PrismaService).sessionIncident.create({
        data: {
          sessionId,
          tipo: "fora_do_ar",
          origem,
          inicio,
          fim: new Date(inicio.getTime() + duracaoMs),
        },
      });
    };

    it("surpresa que chega com comando em andamento é ignorada: o comando vence e ela é encerrada ao ser lida", async () => {
      const comando = await insertRow(l.sessionId, "comando", -1000, 60_000);
      const surpresa = await insertRow(l.sessionId, "surpresa", -500, 60_000);
      const s = await get(l);
      expect(s.atual?.id).toBe(comando.id);
      const row = await app
        .get(PrismaService)
        .sessionIncident.findUniqueOrThrow({ where: { id: surpresa.id } });
      expect(row.encerradoEm).not.toBeNull();
      // depois do fim do comando a surpresa ignorada não volta
      await request(server).delete("/api/test/incident").set(auth(l));
      expect((await get(l)).atual).toBeNull();
    });

    it("surpresa que chegou durante um comando já terminado é ignorada, mesmo sem leitura no meio", async () => {
      // comando de 300 s que acabou há 5 s; a surpresa começou 10 s antes do fim dele e ainda dura
      await insertRow(l.sessionId, "comando", -305_000, 300_000);
      const surpresa = await insertRow(l.sessionId, "surpresa", -15_000, 20_000);
      const s = await get(l);
      expect(s.atual).toBeNull();
      const row = await app
        .get(PrismaService)
        .sessionIncident.findUniqueOrThrow({ where: { id: surpresa.id } });
      expect(row.encerradoEm).not.toBeNull();
    });

    it("surpresa que começa depois de um comando encerrado cedo vira o incidente atual", async () => {
      await request(server)
        .post("/api/test/incident")
        .set(auth(l))
        .send({ tipo: "fora_do_ar", segundos: 300 });
      await request(server).delete("/api/test/incident").set(auth(l));
      const prisma = app.get(PrismaService);
      const comando = await prisma.sessionIncident.findFirstOrThrow({
        where: { sessionId: l.sessionId, origem: "comando" },
        orderBy: { inicio: "desc" },
      });
      // Começa 1 ms depois do encerramento do comando (já no passado): sem esperar o relógio real.
      const inicio = new Date(comando.encerradoEm!.getTime() + 1);
      const surpresa = await prisma.sessionIncident.create({
        data: {
          sessionId: l.sessionId,
          tipo: "fora_do_ar",
          origem: "surpresa",
          inicio,
          fim: new Date(inicio.getTime() + 20_000),
        },
      });
      expect(Date.now()).toBeGreaterThan(inicio.getTime());
      const s = await get(l);
      expect(s.atual?.id).toBe(surpresa.id);
      expect(s.atual?.status).toBe("em_andamento");
    });

    it("surpresa marcada para depois de um comando encerrado cedo ainda dispara", async () => {
      await request(server)
        .post("/api/test/incident")
        .set(auth(l))
        .send({ tipo: "fora_do_ar", segundos: 300 });
      const futura = await insertRow(l.sessionId, "surpresa", 90_000, 20_000);
      // o comando ainda roda: a surpresa continua agendada
      expect((await get(l)).proximos.map((p) => p.id)).toEqual([futura.id]);
      await request(server).delete("/api/test/incident").set(auth(l));
      const s = await get(l);
      expect(s.atual).toBeNull();
      expect(s.proximos.map((p) => p.id)).toEqual([futura.id]);
    });

    it("DELETE incident/surpresas deixa proximos vazio", async () => {
      const u = await login(server, "unstable_user", { seed: "inc-01" });
      expect((await get(u)).proximos.length).toBeGreaterThan(0);
      expect((await request(server).delete("/api/test/incident/surpresas").set(auth(u))).status).toBe(204);
      expect((await get(u)).proximos).toEqual([]);
    });
  });
});
