import { randomUUID } from "node:crypto";
import { brasiliaDay } from "@gamebug/shared";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { vi } from "vitest";

type Server = Parameters<typeof request>[0];

/** Instante de Brasília (UTC−3 fixo): `brt("2027-12-05T12:00:00")`. */
export const brt = (local: string) => new Date(`${local}-03:00`);

export const CARTAO = { numero: "4111 1111 1111 1111", nome: "ANA TESTE", validade: "12/30", cvv: "123" };
export const CARTAO_RECUSA_RENOVACAO = { ...CARTAO, numero: "4000 0000 0000 0341" };
export const CARTAO_RECUSADO = { ...CARTAO, numero: "4000 0000 0000 0002" };

/** As rotas da assinatura com o token de uma sessão (ou sem login, com `token` null). */
export function cliente(server: Server, token: string | null) {
  const auth = (r: request.Test) => (token ? r.set("Authorization", `Bearer ${token}`) : r);
  return {
    plans: () => auth(request(server).get("/api/plans")),
    get: () => auth(request(server).get("/api/subscription")),
    assinar: (body: object) => auth(request(server).post("/api/subscription")).send(body),
    mudar: (plano: string) => auth(request(server).patch("/api/subscription")).send({ plano }),
    cancelar: () => auth(request(server).delete("/api/subscription")),
    reativar: () => auth(request(server).post("/api/subscription/reactivate")),
    cartao: (cartao: object) => auth(request(server).put("/api/subscription/card")).send({ cartao }),
    pagar: () => auth(request(server).post("/api/subscription/retry")),
    cobrancas: () => auth(request(server).get("/api/subscription/charges")),
    reset: () => auth(request(server).post("/api/test/reset")),
  };
}

/**
 * Relógio dos testes: congela o `Date` num segundo inteiro (`base`, a hora real de agora) e põe o relógio
 * de cada sessão exatamente no `alvo` gravando o deslocamento `alvo − base` (sempre ≥ 0: o banco não aceita
 * deslocamento negativo, por isso os alvos ficam no futuro). Chame `vi.useRealTimers()` no `afterEach`.
 */
export function relogio(prisma: PrismaClient) {
  const base = Math.floor(Date.now() / 1000) * 1000;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(base);
  return async (sessionId: string, alvo: Date) => {
    const deslocamento = (alvo.getTime() - base) / 1000;
    if (!Number.isInteger(deslocamento) || deslocamento < 0) {
      throw new Error(`Alvo do relógio inválido: ${alvo.toISOString()}`);
    }
    await prisma.testSession.update({ where: { id: sessionId }, data: { clockOffsetSeconds: deslocamento } });
  };
}

/** As rotas de acesso (Jogar, biblioteca, detalhe, carrinho, renovação e checkout) com o token de uma sessão. */
export function acesso(server: Server, token: string) {
  const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
  const carrinho = () => auth(request(server).get("/api/cart"));
  return {
    jogar: (id: number) => auth(request(server).post(`/api/library/${id}/play`)),
    biblioteca: () => auth(request(server).get("/api/library")),
    detalhe: (slug: string) => auth(request(server).get(`/api/games/${slug}`)),
    carrinho,
    alugar: async (jogo_id: number) => {
      const hoje = brasiliaDay(new Date((await carrinho()).body.agora as string));
      return auth(request(server).post("/api/cart/items")).send({
        jogo_id,
        tipo: "aluguel",
        dias: 3,
        inicio: hoje,
      });
    },
    remover: (jogoId: number) => auth(request(server).delete(`/api/cart/items/${jogoId}`)),
    renovar: (rentalId: string) =>
      auth(request(server).post(`/api/rentals/${rentalId}/renew`)).send({ dias: 3 }),
    pagar: async () => {
      const total = (await carrinho()).body.total as number;
      return auth(request(server).post("/api/checkout"))
        .set("Idempotency-Key", randomUUID())
        .send({
          comprador: { nome: "Ana Teste", cpf: "529.982.247-25", email: "ana@example.com" },
          pagamento: { tipo: "cartao", ...CARTAO, parcelas: 1 },
          total_esperado: total,
        });
    },
  };
}
