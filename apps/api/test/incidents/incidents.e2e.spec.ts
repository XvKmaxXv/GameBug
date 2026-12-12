import type { INestApplication } from "@nestjs/common";
import { MSG_INCIDENTE_EM_ANDAMENTO, type IncidentState } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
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

    it("manutenção com aviso: avisado, e o início vem depois do aviso", async () => {
      const r = await request(server)
        .post("/api/test/incident")
        .set(auth(l))
        .send({ tipo: "manutencao", aviso_segundos: 10 });
      expect(r.status).toBe(201);
      expect(r.body.status).toBe("avisado");
      expect(Date.parse(r.body.inicio) - Date.parse(r.body.aviso_em)).toBe(10_000);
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

    it("comando cancela surpresas que cairiam durante ele", async () => {
      const u = await login(server, "unstable_user", { seed: "inc-01" });
      const antes = (await get(u)).proximos;
      const alvo = Date.parse(antes[0]!.aviso_em ?? antes[0]!.inicio);
      const segundos = Math.min(600, Math.ceil((alvo - Date.now()) / 1000) + 1);
      await request(server).post("/api/test/incident").set(auth(u)).send({ tipo: "fora_do_ar", segundos });
      const depois = await get(u);
      expect(depois.proximos.length).toBe(antes.length - 1);
    });

    it("DELETE incident/surpresas deixa proximos vazio", async () => {
      const u = await login(server, "unstable_user", { seed: "inc-01" });
      expect((await get(u)).proximos.length).toBeGreaterThan(0);
      expect((await request(server).delete("/api/test/incident/surpresas").set(auth(u))).status).toBe(204);
      expect((await get(u)).proximos).toEqual([]);
    });
  });
});
