import { describe, expect, it } from "vitest";
import { sessionStatus } from "../../src/admin/session-status";

const ENV = { SESSION_MAX_HOURS: 2, SESSION_IDLE_MINUTES: 30 };
const INICIO = new Date("2026-03-10T12:00:00.000Z");
const MIN = 60;

/** Sessão recém-criada, com o relógio do login deslocado `segundos` à frente. */
const sessao = (segundos = 0, extra: { revokedAt?: Date; revokeReason?: string } = {}) => ({
  revokedAt: extra.revokedAt ?? null,
  revokeReason: extra.revokeReason ?? null,
  startedAt: INICIO,
  lastActivityAt: INICIO,
  authClockOffsetSeconds: segundos,
});

describe("sessionStatus (regras corretas da Etapa 1)", () => {
  it("revogada por logout → encerrada com o motivo gravado", () => {
    const s = sessao(0, { revokedAt: INICIO, revokeReason: "logout" });
    expect(sessionStatus(s, ENV, INICIO)).toEqual({ status: "encerrada", motivo: "logout" });
  });

  it("nova → ativa, sem motivo", () => {
    expect(sessionStatus(sessao(), ENV, INICIO)).toEqual({ status: "ativa", motivo: null });
  });

  it("relógio do login 31 min à frente → inatividade", () => {
    expect(sessionStatus(sessao(31 * MIN), ENV, INICIO)).toEqual({
      status: "encerrada",
      motivo: "inatividade",
    });
  });

  it("30 min exatos de inatividade ainda é ativa (a regra é `>`)", () => {
    expect(sessionStatus(sessao(30 * MIN), ENV, INICIO)).toEqual({ status: "ativa", motivo: null });
  });

  it("3 h à frente → duracao_maxima (vence a inatividade)", () => {
    expect(sessionStatus(sessao(3 * 3600), ENV, INICIO)).toEqual({
      status: "encerrada",
      motivo: "duracao_maxima",
    });
  });

  it("SESSION_IDLE_MINUTES 60 e 31 min à frente → ativa", () => {
    const env = { ...ENV, SESSION_IDLE_MINUTES: 60 };
    expect(sessionStatus(sessao(31 * MIN), env, INICIO)).toEqual({ status: "ativa", motivo: null });
  });

  it("a hora real conta junto com o deslocamento do login", () => {
    const agora = new Date(INICIO.getTime() + 31 * MIN * 1000);
    expect(sessionStatus(sessao(), ENV, agora)).toEqual({ status: "encerrada", motivo: "inatividade" });
  });
});
