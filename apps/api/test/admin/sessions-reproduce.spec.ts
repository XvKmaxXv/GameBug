import { describe, expect, it } from "vitest";
import { AdminSessionsService } from "../../src/admin/admin-sessions.service";

/** Sessão de uma conta do cadastro, com o prisma trocado por um dublê (sem banco). */
function servico(username: string) {
  const sessao = {
    id: "11111111-1111-4111-8111-111111111111",
    accountId: "acc",
    username,
    seed: null,
    startedAt: new Date("2026-03-10T12:00:00Z"),
    lastSeenAt: new Date("2026-03-10T12:00:00Z"),
    lastActivityAt: new Date("2026-03-10T12:00:00Z"),
    revokedAt: null,
    revokeReason: null,
    clockOffsetSeconds: 0,
    authClockOffsetSeconds: 0,
    activeBugs: [],
    account: { activeBugs: [] }, // BUGS_ENABLED=false: a conta não tem bug ligado
  };
  const prisma = {
    testSession: { findUnique: () => Promise.resolve(sessao) },
    sessionEvent: { findMany: () => Promise.resolve([]) },
    sessionIncident: { findMany: () => Promise.resolve([]) },
  };
  const incidents = { toDto: () => ({}) };
  const env = { SESSION_MAX_HOURS: 2, SESSION_IDLE_MINUTES: 30, BUGS_ENABLED: false };
  const agora = new Date("2026-03-10T12:01:00Z");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- dublês mínimos
  return new AdminSessionsService(prisma as any, incidents as any, env as any, () => agora);
}

describe("reproduzir de contas do cadastro (BUGS_ENABLED=false)", () => {
  it("conta @auth-bug.test mantém o texto do domínio, mesmo sem bug ativo", async () => {
    const r = await servico("Bug@Auth-Bug.test").detail("11111111-1111-4111-8111-111111111111");
    expect(r.reproduzir).toContain("Contas do domínio `@auth-bug.test` recebem os bugs");
  });

  it("conta de outro domínio diz que não tem bugs", async () => {
    const r = await servico("ana@exemplo.com").detail("11111111-1111-4111-8111-111111111111");
    expect(r.reproduzir).toContain("Contas fora do domínio `@auth-bug.test` não têm bugs");
  });
});
