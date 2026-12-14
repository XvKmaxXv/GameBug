import type { INestApplication } from "@nestjs/common";
import { type AdminSchema, type AdminScreens, LOCATOR_POLICY, MSG_ADMIN_LOGIN } from "@gamebug/shared";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SCHEMA_EXAMPLES } from "../../src/admin/schema-examples";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { adminCookie } from "../helpers/admin";

type Server = Parameters<typeof request>[0];

describe("admin: telas e esquema do banco", () => {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  let cookie: string;

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer() as Server;
    prisma = app.get(PrismaService);
    cookie = await adminCookie(server);
  });
  afterAll(async () => app.close());

  const get = (path: string) => request(server).get(`/api/admin${path}`).set("Cookie", cookie);

  it("GET /screens devolve a política de localizadores, na mesma ordem", async () => {
    const r = await get("/screens");
    expect(r.status).toBe(200);
    const body = r.body as AdminScreens;
    expect(body.telas).toEqual(
      Object.entries(LOCATOR_POLICY).map(([rota, classificacao]) => ({ rota, classificacao })),
    );
    expect(body.telas.find((t) => t.rota === "/checkout")?.classificacao).toBe("sem_nada");
    expect(body.telas.some((t) => t.rota.startsWith("/admin"))).toBe(false);
  });

  describe("GET /schema", () => {
    let body: AdminSchema;
    beforeAll(async () => {
      const r = await get("/schema");
      expect(r.status, r.text).toBe(200);
      body = r.body as AdminSchema;
    });
    const tabela = (nome: string) => {
      const t = body.tabelas.find((x) => x.nome === nome);
      expect(t, `tabela ${nome}`).toBeDefined();
      return t!;
    };
    const coluna = (t: string, c: string) => {
      const col = tabela(t).colunas.find((x) => x.nome === c);
      expect(col, `coluna ${t}.${c}`).toBeDefined();
      return col!;
    };

    it("test_sessions traz a descrição do model e o gabarito com tipo e descrição", () => {
      expect(tabela("test_sessions").descricao).toBe(
        "Sessão de teste: criada a cada login. Guarda o gabarito (bugs ativos) e o relógio próprio.",
      );
      // Listas do Prisma (String[]) viram colunas sem NOT NULL no PostgreSQL: o admin mostra o que o banco tem.
      expect(coluna("test_sessions", "active_bugs")).toMatchObject({
        tipo: "text[]",
        nulo: true,
        descricao: "Gabarito da sessão. Nunca é exposto fora do admin.",
      });
    });

    it("tipo, nulo e padrão vêm do pg_catalog", () => {
      expect(coluna("session_events", "real_at").tipo).toBe("timestamp(3) with time zone");
      expect(coluna("test_sessions", "seed").nulo).toBe(true);
      expect(coluna("test_sessions", "username").nulo).toBe(false);
      expect(coluna("test_sessions", "clock_offset_seconds").padrao).toBe("0");
      expect(coluna("test_sessions", "id").descricao).toBeNull();
    });

    it("colunas na ordem da tabela e tabelas por nome", () => {
      expect(tabela("test_sessions").colunas[0]!.nome).toBe("id");
      const nomes = body.tabelas.map((t) => t.nome);
      expect(nomes).toEqual([...nomes].sort());
    });

    it("tabelas do admin presentes e com descrição; sem _prisma_migrations; toda tabela descrita", () => {
      expect(tabela("custom_packs").descricao).toBeTruthy();
      expect(tabela("custom_users").descricao).toBeTruthy();
      expect(body.tabelas.map((t) => t.nome)).not.toContain("_prisma_migrations");
      for (const t of body.tabelas) expect(t.descricao, t.nome).not.toBeNull();
    });

    it("conexão sem a senha", () => {
      expect(Object.keys(body.conexao).sort()).toEqual(["banco", "comando", "host", "porta"]);
      expect(body.conexao.comando).toMatch(/^docker compose exec db psql -U \S+ -d \S+$/);
    });

    it("os exemplos rodam no banco", async () => {
      expect(body.exemplos.length).toBeGreaterThanOrEqual(3);
      for (const e of body.exemplos) {
        await expect(prisma.$queryRawUnsafe(e.sql), e.titulo).resolves.toBeDefined();
      }
    });

    it("o bloco SQL do README é cópia exata dos exemplos", () => {
      const readme = readFileSync(fileURLToPath(new URL("../../../../README.md", import.meta.url)), "utf8");
      const bloco = /Consultas prontas da tela Banco[^\n]*\n\n```sql\n([\s\S]*?)```/.exec(readme)?.[1];
      expect(bloco, "bloco ```sql das consultas prontas no README").toBeDefined();
      expect(bloco).toBe(SCHEMA_EXAMPLES.map((e) => `-- ${e.titulo}\n${e.sql}\n`).join(""));
    });
  });

  it("sem cookie dá 401 nas duas rotas", async () => {
    for (const path of ["/screens", "/schema"]) {
      const r = await request(server).get(`/api/admin${path}`);
      expect(r.status).toBe(401);
      expect(r.body.detail).toBe(MSG_ADMIN_LOGIN);
    }
  });
});
