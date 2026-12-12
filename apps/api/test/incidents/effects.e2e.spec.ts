import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { MSG_FORA_DO_AR, MSG_MANUTENCAO, MSG_PAGAMENTO_FORA } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SLEEP } from "../../src/common/sleep";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login, refresh, type LoggedIn } from "../helpers/login";
import { CARTAO } from "../subscription/helpers";

const VALE = 3; // vale-dos-ecos, R$ 79,90
const NOITE = 20; // noite-sem-lua, R$ 79,90
const CPF = "529.982.247-25";

describe("incidentes: efeitos por sessão", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;
  const sleep = vi.fn(async (_ms: number) => {});

  beforeAll(async () => {
    app = await createTestApp({ configure: (b) => b.overrideProvider(SLEEP).useValue(sleep) });
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());

  let qa: LoggedIn;
  beforeEach(async () => {
    await truncateAll(prisma);
    sleep.mockClear();
    qa = await login(server, "qa_user");
  });

  const auth = (l: LoggedIn) => ({ Authorization: `Bearer ${l.accessToken}` });
  const disparar = async (l: LoggedIn, body: object) => {
    const r = await request(server).post("/api/test/incident").set(auth(l)).send(body);
    expect(r.status, r.text).toBe(201);
  };
  const encerrar = async (l: LoggedIn) =>
    expect((await request(server).delete("/api/test/incident").set(auth(l))).status).toBe(204);
  const carrinho = (l: LoggedIn) => request(server).get("/api/cart").set(auth(l));
  /** O carrinho sem o `agora` (que muda a cada leitura). */
  const conteudo = async (l: LoggedIn) => {
    const { agora: _agora, ...resto } = (await carrinho(l)).body as Record<string, unknown>;
    return resto;
  };
  const add = (l: LoggedIn, jogo_id: number) =>
    request(server).post("/api/cart/items").set(auth(l)).send({ jogo_id });
  const pedidos = async (l: LoggedIn) =>
    (await request(server).get("/api/orders").set(auth(l))).body as { id: string; status: string }[];
  const checkout = async (l: LoggedIn, key: string) => {
    const total = (await carrinho(l)).body.total as number;
    return request(server)
      .post("/api/checkout")
      .set(auth(l))
      .set("Idempotency-Key", key)
      .send({
        comprador: { nome: "Ana Teste", cpf: CPF, email: `qa+${randomUUID()}@exemplo.test` },
        pagamento: { tipo: "cartao", ...CARTAO, parcelas: 1 },
        total_esperado: total,
      });
  };
  /** O supertest vê o socket destruído como erro de rede, sem resposta. */
  const cortada = (t: request.Test) => expect(t.then((r) => r)).rejects.toThrow(/ECONNRESET|socket hang up/);

  const indisponivel = (r: request.Response, motivo: string, detail: string) => {
    expect(r.status, r.text).toBe(503);
    expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
    expect(r.body).toMatchObject({
      type: "about:blank",
      title: "Serviço indisponível",
      status: 503,
      detail,
      motivo,
    });
    const retry = Number(r.headers["retry-after"]);
    expect(Number.isInteger(retry)).toBe(true);
    expect(retry).toBeGreaterThanOrEqual(1);
    return retry;
  };

  describe("fora_do_ar", () => {
    it("503 com motivo e Retry-After; o que é isento continua 200", async () => {
      await disparar(qa, { tipo: "fora_do_ar", segundos: 5 });
      const retry = indisponivel(await carrinho(qa), "fora_do_ar", MSG_FORA_DO_AR);
      expect(retry).toBeLessThanOrEqual(5);

      expect((await request(server).get("/api/test/clock").set(auth(qa))).status).toBe(200);
      // O roteador do Express não diferencia maiúsculas: a isenção também não.
      expect((await request(server).get("/api/TEST/clock").set(auth(qa))).status).toBe(200);
      expect((await request(server).get("/api/health").set("Cookie", qa.cookies)).status).toBe(200);
      const outra = await login(server, "qa_user");
      expect((await carrinho(outra)).status).toBe(200);
      expect((await request(server).get("/api/games")).status).toBe(200);
    });

    it("a renovação do token responde 503 e não derruba a sessão", async () => {
      await disparar(qa, { tipo: "fora_do_ar" });
      const { r } = await refresh(server, qa);
      indisponivel(r, "fora_do_ar", MSG_FORA_DO_AR);
      await encerrar(qa);
      const depois = await refresh(server, qa);
      expect(depois.r.status, depois.r.text).toBe(200);
    });

    it("manutenção sem aviso: 503 manutencao", async () => {
      await disparar(qa, { tipo: "manutencao", aviso_segundos: 0 });
      indisponivel(await carrinho(qa), "manutencao", MSG_MANUTENCAO);
    });
  });

  describe("pagamento_fora", () => {
    beforeEach(async () => {
      await disparar(qa, { tipo: "pagamento_fora" });
    });

    it("as 7 rotas de pagamento respondem 503; o resto funciona", async () => {
      const id = randomUUID();
      const rotas: [method: "post" | "patch" | "put", path: string][] = [
        ["post", "/api/checkout"],
        ["post", `/api/orders/${id}/pix/confirm`],
        ["post", "/api/subscription"],
        ["patch", "/api/subscription"],
        ["put", "/api/subscription/card"],
        ["post", "/api/subscription/retry"],
        ["post", `/api/rentals/${id}/renew`],
      ];
      for (const [m, p] of rotas) {
        indisponivel(
          await request(server)[m](p).set(auth(qa)).send({}),
          "pagamento_fora",
          MSG_PAGAMENTO_FORA,
        );
      }
      // Maiúsculas chegam à mesma rota: o 503 também vale.
      indisponivel(
        await request(server).post("/api/CHECKOUT").set(auth(qa)).send({}),
        "pagamento_fora",
        MSG_PAGAMENTO_FORA,
      );
      expect((await carrinho(qa)).status).toBe(200);
      expect((await add(qa, VALE)).status).toBe(201);
    });

    it("o checkout com carrinho cheio: 503, carrinho igual e nenhum pedido novo", async () => {
      expect((await add(qa, VALE)).status).toBe(201);
      const antes = await conteudo(qa);
      const pedidosAntes = await pedidos(qa);
      indisponivel(await checkout(qa, "k1"), "pagamento_fora", MSG_PAGAMENTO_FORA);
      expect(await conteudo(qa)).toEqual(antes);
      expect(await pedidos(qa)).toEqual(pedidosAntes);
    });
  });

  it("lentidao: dorme atraso_ms numa rota comum e nada nas isentas", async () => {
    await disparar(qa, { tipo: "lentidao", atraso_ms: 1200 });
    expect((await carrinho(qa)).status).toBe(200);
    expect(sleep).toHaveBeenCalledWith(1200);
    sleep.mockClear();
    expect((await request(server).get("/api/test/clock").set(auth(qa))).status).toBe(200);
    expect(sleep).not.toHaveBeenCalled();
  });

  describe("queda_conexao", () => {
    it("a ação é processada, a conexão cai e o incidente acaba", async () => {
      await disparar(qa, { tipo: "queda_conexao" });
      await cortada(request(server).post("/api/cart/items").set(auth(qa)).send({ jogo_id: VALE }));
      const itens = (await carrinho(qa)).body.itens as { jogo_id: number }[];
      expect(itens.map((i) => i.jogo_id)).toEqual([VALE]);
      expect((await add(qa, NOITE)).status).toBe(201);
    });

    it("as rotas de autenticação não sofrem a queda nem a consomem", async () => {
      await disparar(qa, { tipo: "queda_conexao" });
      const { r } = await refresh(server, qa);
      expect(r.status, r.text).toBe(200);
      const estado = await request(server).get("/api/test/incident").set(auth(qa));
      expect(estado.body.atual).toMatchObject({ tipo: "queda_conexao", status: "em_andamento" });
      await cortada(request(server).post("/api/cart/items").set(auth(qa)).send({ jogo_id: VALE }));
    });

    it("checkout cortado: repetir com a mesma chave devolve 200 e o mesmo pedido", async () => {
      expect((await add(qa, VALE)).status).toBe(201);
      const antes = await pedidos(qa);
      await disparar(qa, { tipo: "queda_conexao" });
      await cortada(
        request(server)
          .post("/api/checkout")
          .set(auth(qa))
          .set("Idempotency-Key", "k1")
          .send({
            comprador: { nome: "Ana Teste", cpf: CPF, email: "qa@exemplo.test" },
            pagamento: { tipo: "cartao", ...CARTAO, parcelas: 1 },
            total_esperado: 79.9,
          }),
      );
      const depois = await pedidos(qa);
      expect(depois).toHaveLength(antes.length + 1);
      const novo = depois.find((p) => !antes.some((a) => a.id === p.id))!;
      expect(novo.status).toBe("pago");

      const r = await request(server)
        .post("/api/checkout")
        .set(auth(qa))
        .set("Idempotency-Key", "k1")
        .send({
          comprador: { nome: "Ana Teste", cpf: CPF, email: "qa@exemplo.test" },
          pagamento: { tipo: "cartao", ...CARTAO, parcelas: 1 },
          total_esperado: 79.9,
        });
      expect(r.status, r.text).toBe(200);
      expect(r.body.id).toBe(novo.id);
      expect(await pedidos(qa)).toHaveLength(antes.length + 1);
    });
  });

  it("assinatura: a cobrança do fim do teste espera o pagamento voltar", async () => {
    const assinar = await request(server)
      .post("/api/subscription")
      .set(auth(qa))
      .send({ plano: "premium", teste_gratis: true, cartao: CARTAO });
    expect(assinar.status, assinar.text).toBe(201);
    await disparar(qa, { tipo: "pagamento_fora" });
    await request(server).post("/api/test/clock/advance").set(auth(qa)).send({ dias: 8 });

    const durante = await request(server).get("/api/subscription").set(auth(qa));
    expect(durante.body.status).toBe("teste");
    expect(await prisma.subscriptionCharge.count({ where: { sessionId: qa.sessionId } })).toBe(0);

    await encerrar(qa);
    const depois = await request(server).get("/api/subscription").set(auth(qa));
    expect(depois.body.status).toBe("ativa");
    expect(await prisma.subscriptionCharge.findMany({ where: { sessionId: qa.sessionId } })).toMatchObject([
      { tipo: "renovacao", status: "aprovada" },
    ]);
  });
});
