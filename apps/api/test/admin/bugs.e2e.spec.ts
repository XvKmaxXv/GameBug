import type { INestApplication } from "@nestjs/common";
import { MSG_ADMIN_LOGIN } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CHAOS_SEEDS } from "../../src/bugs/definitions/catalog";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { adminCookie } from "../helpers/admin";
import { login } from "../helpers/login";

type Server = Parameters<typeof request>[0];
type Bug = { codigo: string; escopo: string; pacotes: string[] };

function withApp(
  env: Record<string, string> | undefined,
  fn: (c: { app: INestApplication; server: Server; prisma: PrismaService; cookie: string }) => void,
) {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  let cookie: string;
  const ctx = {
    get app() {
      return app;
    },
    get server() {
      return server;
    },
    get prisma() {
      return prisma;
    },
    get cookie() {
      return cookie;
    },
  };
  beforeAll(async () => {
    app = await createTestApp(env ? { env } : {});
    server = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
    cookie = await adminCookie(server);
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(prisma));
  fn(ctx);
}

describe("admin: catálogo de bugs e prévia do chaos_user", () => {
  withApp(undefined, (c) => {
    const get = (path: string) => request(c.server).get(`/api/admin${path}`).set("Cookie", c.cookie);
    const bug = (itens: Bug[], codigo: string) => itens.find((b) => b.codigo === codigo)!;

    it("catálogo: totais, escopo e pacotes fixos e próprios", async () => {
      const r = await get("/bugs");
      expect(r.status, r.text).toBe(200);
      expect(r.body.total).toBe(76);
      expect(r.body.sorteaveis).toBe(74);
      expect(r.body.itens).toHaveLength(76);
      const codigos = (r.body.itens as Bug[]).map((b) => b.codigo);
      expect(codigos).toEqual([...codigos].sort());
      expect(bug(r.body.itens, "CHK_TOTAL_CENTAVO").pacotes).toEqual(["checkout"]);
      expect(bug(r.body.itens, "AUTH_EMAIL_DUPLICADO")).toMatchObject({ escopo: "conta", pacotes: [] });
      expect(bug(r.body.itens, "CAT_FILTRO_PRECO_EXCLUSIVO").pacotes).toEqual([]);

      const p = await request(c.server)
        .post("/api/admin/packs")
        .set("Cookie", c.cookie)
        .send({ nome: "p_um", bugs: ["CHK_TOTAL_CENTAVO"] });
      expect(p.status, p.text).toBe(201);
      expect(bug((await get("/bugs")).body.itens, "CHK_TOTAL_CENTAVO").pacotes).toEqual(["checkout", "p_um"]);
    });

    it("seeds conhecidas: os 3 itens de CHAOS_SEEDS e valem", async () => {
      const r = await get("/bugs");
      expect(r.body.seeds_conhecidas.valem).toBe(true);
      expect(r.body.seeds_conhecidas.chaos_bug_count).toBe(5);
      expect(r.body.seeds_conhecidas.itens).toEqual(
        Object.entries(CHAOS_SEEDS).map(([codigo, seed]) => ({ codigo, seed })),
      );
    });

    it.each(["cat-0005", "cat-0002", "x-01"])(
      "a prévia da seed %s bate com o login do chaos_user",
      async (seed) => {
        const r = await get(`/chaos?seed=${seed}`);
        expect(r.status, r.text).toBe(200);
        const l = await login(c.server, "chaos_user", { seed });
        const sessao = await c.prisma.testSession.findUniqueOrThrow({ where: { id: l.sessionId } });
        expect((r.body.bugs as Bug[]).map((b) => b.codigo)).toEqual(sessao.activeBugs);
        if (seed === "cat-0005") {
          const cods = (r.body.bugs as Bug[]).map((b) => b.codigo);
          expect(cods).toContain("CAT_FILTRO_PRECO_EXCLUSIVO");
          expect(cods).toContain("CAT_TOTAL_ERRADO");
        }
      },
    );

    it("as surpresas batem com as gravadas no login", async () => {
      const seed = "cat-0005";
      const r = await get(`/chaos?seed=${seed}`);
      const l = await login(c.server, "chaos_user", { seed });
      const sessao = await c.prisma.testSession.findUniqueOrThrow({
        where: { id: l.sessionId },
        include: { incidents: { where: { origem: "surpresa" }, orderBy: { inicio: "asc" } } },
      });
      expect(r.body.surpresas.length).toBeGreaterThan(0);
      expect(sessao.incidents).toHaveLength(r.body.surpresas.length);
      // Pareia sem depender da ordem: cada surpresa casa com uma gravada (mesmo tipo e início), uma vez só.
      const livres = sessao.incidents.map((inc) => ({
        tipo: inc.tipo,
        inicio: (inc.inicio.getTime() - sessao.startedAt.getTime()) / 1000,
      }));
      for (const s of r.body.surpresas as { tipo: string; inicio_segundos: number }[]) {
        const i = livres.findIndex((g) => g.tipo === s.tipo && Math.abs(g.inicio - s.inicio_segundos) < 2);
        expect(i, `surpresa ${s.tipo} em ${s.inicio_segundos} s sem par gravado`).toBeGreaterThanOrEqual(0);
        livres.splice(i, 1);
      }
      expect(livres).toEqual([]);
    });

    it("seed ausente ou fora do formato dá 422", async () => {
      expect((await get("/chaos?seed=a%20b")).status).toBe(422);
      expect((await get("/chaos")).status).toBe(422);
    });

    it("sem cookie dá 401 nas duas rotas", async () => {
      for (const path of ["/bugs", "/chaos?seed=x-01"]) {
        const r = await request(c.server).get(`/api/admin${path}`);
        expect(r.status).toBe(401);
        expect(r.body.detail).toBe(MSG_ADMIN_LOGIN);
      }
    });
  });
});

describe("admin: prévia com CHAOS_BUG_COUNT=3", () => {
  withApp({ CHAOS_BUG_COUNT: "3" }, (c) => {
    it("sorteia 3 bugs e as seeds conhecidas não valem", async () => {
      const chaos = await request(c.server).get("/api/admin/chaos?seed=cat-0005").set("Cookie", c.cookie);
      expect(chaos.body.bugs).toHaveLength(3);
      expect(chaos.body.chaos_bug_count).toBe(3);
      const bugs = await request(c.server).get("/api/admin/bugs").set("Cookie", c.cookie);
      expect(bugs.body.seeds_conhecidas).toMatchObject({ valem: false, chaos_bug_count: 3 });
      expect(bugs.body.seeds_conhecidas.itens).toHaveLength(3);
    });
  });
});

describe("admin: prévia com BUGS_ENABLED=false", () => {
  withApp({ BUGS_ENABLED: "false" }, (c) => {
    it("avisa bugs_enabled false e ainda mostra os 5 bugs", async () => {
      const r = await request(c.server).get("/api/admin/chaos?seed=cat-0005").set("Cookie", c.cookie);
      expect(r.body.bugs_enabled).toBe(false);
      expect(r.body.bugs).toHaveLength(5);
    });
  });
});
