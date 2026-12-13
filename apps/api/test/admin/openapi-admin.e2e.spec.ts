import { Script } from "node:vm";
import type { INestApplication } from "@nestjs/common";
import { MSG_ADMIN_LOGIN } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp } from "../helpers/create-test-app";
import { adminCookie } from "../helpers/admin";

type Server = Parameters<typeof request>[0];

interface Operation {
  tags?: string[];
  description?: string;
  security?: Record<string, unknown>[];
  responses: Record<string, unknown>;
}
interface AdminDoc {
  info: { title: string; description: string };
  tags: { name: string; description?: string }[];
  paths: Record<string, Record<string, Operation>>;
  components?: { securitySchemes?: Record<string, unknown> };
}

/** As 16 operações do admin (método e caminho). */
const OPERACOES = [
  "post /api/admin/login",
  "post /api/admin/logout",
  "get /api/admin/me",
  "get /api/admin/sessions",
  "get /api/admin/sessions/{id}",
  "get /api/admin/bugs",
  "get /api/admin/chaos",
  "get /api/admin/packs",
  "post /api/admin/packs",
  "put /api/admin/packs/{nome}",
  "delete /api/admin/packs/{nome}",
  "get /api/admin/users",
  "post /api/admin/users",
  "delete /api/admin/users/{usuario}",
  "get /api/admin/screens",
  "get /api/admin/schema",
];

describe("Swagger do admin", () => {
  let app: INestApplication;
  let server: Server;
  let cookie: string;

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer() as Server;
    cookie = await adminCookie(server);
  });
  afterAll(async () => app.close());

  describe("portão", () => {
    for (const path of ["/api/admin/docs", "/api/admin/openapi.json", "/api/admin/openapi.yaml"]) {
      it(`${path} sem o cookie → 401 Problem Details`, async () => {
        const r = await request(server).get(path);
        expect(r.status).toBe(401);
        expect(r.headers["content-type"]).toContain("application/problem+json");
        expect((JSON.parse(r.text) as { detail: string }).detail).toBe(MSG_ADMIN_LOGIN);
        expect(r.text).not.toContain("/api/admin/bugs");
      });

      it(`${path} com o cookie → 200`, async () => {
        const r = await request(server).get(path).set("Cookie", cookie);
        expect(r.status).toBe(200);
      });
    }

    it("os arquivos do Swagger UI do admin (o init leva o documento) também ficam atrás do portão", async () => {
      const r = await request(server).get("/api/admin/docs/swagger-ui-init.js");
      expect(r.status).toBe(401);
      expect(r.text).not.toContain("/api/admin/bugs");
    });

    // O @nestjs/swagger embute o documento no init com String.replace: um "$`" ou "$'" numa
    // descrição vira um padrão especial e quebra o JavaScript (a página do Swagger fica em branco).
    it("o swagger-ui-init.js do admin e o do público são JavaScript válido", async () => {
      const admin = await request(server).get("/api/admin/docs/swagger-ui-init.js").set("Cookie", cookie);
      const publico = await request(server).get("/api/docs/swagger-ui-init.js");
      for (const r of [admin, publico]) {
        expect(r.status).toBe(200);
        expect(() => new Script(r.text)).not.toThrow();
      }
      expect(admin.text).toContain("/api/admin/bugs");
      expect(publico.text).not.toContain("/api/admin");
    });

    it("o openapi.yaml público não cita /api/admin", async () => {
      const r = await request(server).get("/api/openapi.yaml");
      expect(r.status).toBe(200);
      expect(r.text).not.toContain("/api/admin");
    });

    it("as docs do admin liberadas pelo portão vão com Cache-Control: no-store", async () => {
      for (const path of [
        "/api/admin/docs",
        "/api/admin/docs/swagger-ui-init.js",
        "/api/admin/openapi.json",
        "/api/admin/openapi.yaml",
      ]) {
        const r = await request(server).get(path).set("Cookie", cookie);
        expect(r.status, path).toBe(200);
        expect(r.headers["cache-control"], path).toBe("no-store");
      }
    });

    it("o logout fecha as docs: o mesmo cookie volta a dar 401", async () => {
      const sessao = await adminCookie(server);
      for (const path of ["/api/admin/docs", "/api/admin/openapi.json"]) {
        expect((await request(server).get(path).set("Cookie", sessao)).status, path).toBe(200);
      }
      expect((await request(server).post("/api/admin/logout").set("Cookie", sessao)).status).toBe(204);
      for (const path of ["/api/admin/docs", "/api/admin/openapi.json", "/api/admin/openapi.yaml"]) {
        const r = await request(server).get(path).set("Cookie", sessao);
        expect(r.status, path).toBe(401);
      }
    });

    it("o /api/admin/docs-json padrão do Swagger não existe", async () => {
      const r = await request(server).get("/api/admin/docs-json");
      expect(r.status).not.toBe(200);
      expect(r.text).not.toContain("/api/admin/bugs");
    });

    it("um cookie gb_admin inválido não abre as docs", async () => {
      const r = await request(server).get("/api/admin/openapi.json").set("Cookie", "gb_admin=lixo");
      expect(r.status).toBe(401);
    });

    it("o Authorization: Bearer não abre as docs", async () => {
      const token = cookie.split("=")[1]!;
      const r = await request(server).get("/api/admin/openapi.json").set("Authorization", `Bearer ${token}`);
      expect(r.status).toBe(401);
    });
  });

  describe("conteúdo do documento", () => {
    let doc: AdminDoc;
    beforeAll(async () => {
      doc = (await request(server).get("/api/admin/openapi.json").set("Cookie", cookie)).body as AdminDoc;
    });

    it("título, descrição, tag Admin e o cookie gb_admin", () => {
      expect(doc.info.title).toBe("GameBug Admin API");
      expect(doc.info.description).toContain("gabarito");
      expect(doc.tags.map((t) => t.name)).toEqual(["Admin"]);
      expect(doc.tags[0]?.description).toBeTruthy();
      expect(doc.components?.securitySchemes?.admin).toEqual({
        type: "apiKey",
        in: "cookie",
        name: "gb_admin",
      });
    });

    it("só caminhos do admin", () => {
      const paths = Object.keys(doc.paths);
      expect(paths.length).toBeGreaterThan(0);
      for (const p of paths) expect(p.startsWith("/api/admin")).toBe(true);
    });

    it("as 16 operações, e só elas", () => {
      const ops = Object.entries(doc.paths).flatMap(([p, metodos]) =>
        Object.keys(metodos).map((m) => `${m} ${p}`),
      );
      expect(ops.sort()).toEqual([...OPERACOES].sort());
    });

    it("cada operação tem descrição, a tag Admin e o 401; o login tem 422 e 429 e não exige o cookie", () => {
      for (const [p, metodos] of Object.entries(doc.paths)) {
        for (const [m, op] of Object.entries(metodos)) {
          const rotulo = `${m} ${p}`;
          expect(op.description, rotulo).toBeTruthy();
          expect(op.tags, rotulo).toEqual(["Admin"]);
          expect(op.responses["401"], rotulo).toBeDefined();
          if (rotulo === "post /api/admin/login") {
            expect(op.responses["422"], rotulo).toBeDefined();
            expect(op.responses["429"], rotulo).toBeDefined();
            expect(op.security ?? [], rotulo).toEqual([]);
          } else {
            expect(op.security, rotulo).toEqual([{ admin: [] }]);
          }
        }
      }
    });
  });
});
