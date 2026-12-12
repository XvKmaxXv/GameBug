import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CATALOG } from "../src/bugs/catalog";
import { PrismaService } from "../src/prisma/prisma.service";
import { createTestApp } from "./helpers/create-test-app";
import { truncateAll } from "./helpers/db";
import { login, refresh } from "./helpers/login";

/** O canal em tempo real (`text/event-stream`), que não termina sozinho. */
const CANAL = "/api/notifications/stream";

/** Nada do gabarito real pode sair numa rota pública: nem código, nem sintoma, nem a lista de bugs. */
const PROIBIDOS = [
  "activeBugs",
  "active_bugs",
  ...CATALOG.all().flatMap((b) => [b.code, b.symptom, b.presentationId ?? b.code]),
];

function semVazamento(rotulo: string, r: request.Response) {
  const partes = [r.text ?? "", JSON.stringify(r.headers)];
  for (const proibido of PROIBIDOS) {
    for (const parte of partes) expect(parte, `${rotulo} vazou "${proibido}"`).not.toContain(proibido);
  }
}

describe("login de verdade do auth_bug_user não vaza o gabarito", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(app.get(PrismaService));
  });
  afterAll(async () => app.close());

  it("rotas GET, login, me, refresh, ferramentas de teste e logout", async () => {
    const server = app.getHttpServer();
    const loginResp = await request(server)
      .post("/api/auth/login")
      .send({ usuario: "auth_bug_user", senha: "gamebug123" });
    semVazamento("POST /api/auth/login", loginResp);
    const l = await login(server, "auth_bug_user");
    const bearer = { Authorization: `Bearer ${l.accessToken}` };

    const schema = (await request(server).get("/api/openapi.json")).body as {
      paths: Record<string, Record<string, unknown>>;
    };
    const rotasGet = Object.entries(schema.paths)
      // O canal em tempo real fica aberto e não termina: fica de fora da varredura.
      .filter(
        ([path, ops]) =>
          "get" in ops && !path.startsWith("/api/admin") && !path.includes("{") && path !== CANAL,
      )
      .map(([path]) => path);
    for (const path of [...rotasGet, "/api/docs", "/api/redoc"]) {
      semVazamento(`GET ${path}`, await request(server).get(path).set(bearer));
    }
    for (const [path, body] of [
      ["/api/test/clock/advance", { minutos: 1 }],
      ["/api/test/clock/reset", {}],
      ["/api/test/reset", {}],
    ] as const) {
      semVazamento(`POST ${path}`, await request(server).post(path).set(bearer).send(body));
    }
    semVazamento("POST /api/auth/refresh", (await refresh(server, l)).r);
    semVazamento("POST /api/auth/logout", await request(server).post("/api/auth/logout").set(bearer));
  });
});
