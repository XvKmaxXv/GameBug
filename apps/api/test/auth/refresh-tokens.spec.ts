import { createHash } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { RefreshTokenService } from "../../src/auth/refresh-tokens";
import { PrismaService } from "../../src/prisma/prisma.service";
import { SessionsService } from "../../src/sessions/sessions.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";

describe("RefreshTokenService", () => {
  let app: INestApplication;
  let svc: RefreshTokenService;
  let prisma: PrismaService;
  let sessionId: string;

  beforeAll(async () => {
    app = await createTestApp();
    svc = app.get(RefreshTokenService);
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => {
    await truncateAll(prisma);
    sessionId = (await app.get(SessionsService).create("qa_user")).id;
  });

  it("issue guarda só o hash", async () => {
    const raw = await svc.issue(sessionId);
    expect(raw).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const rows = await prisma.refreshToken.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.tokenHash).toBe(createHash("sha256").update(raw).digest("hex"));
    expect(JSON.stringify(rows)).not.toContain(raw);
  });

  it("rotate ok troca o token", async () => {
    const raw = await svc.issue(sessionId);
    const r = await svc.rotate(raw);
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    expect(r.sessionId).toBe(sessionId);
    expect(r.newRaw).not.toBe(raw);
    expect((await svc.rotate(r.newRaw)).kind).toBe("ok");
  });

  it("reuso dentro de 10 s → ok", async () => {
    const raw = await svc.issue(sessionId);
    const t0 = new Date();
    expect((await svc.rotate(raw, t0)).kind).toBe("ok");
    expect((await svc.rotate(raw, new Date(t0.getTime() + 9_000))).kind).toBe("ok");
  });

  it("reuso após 10 s → reuse", async () => {
    const raw = await svc.issue(sessionId);
    const t0 = new Date();
    await svc.rotate(raw, t0);
    expect(await svc.rotate(raw, new Date(t0.getTime() + 11_000))).toEqual({ kind: "reuse", sessionId });
  });

  it("token desconhecido → invalid", async () => {
    expect(await svc.rotate("nao-existe")).toEqual({ kind: "invalid" });
    expect(await svc.rotate("")).toEqual({ kind: "invalid" });
  });

  it("revokeAll apaga os tokens da sessão", async () => {
    const raw = await svc.issue(sessionId);
    await svc.revokeAll(sessionId);
    expect((await svc.rotate(raw)).kind).toBe("invalid");
  });
});
