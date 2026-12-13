import type { INestApplication } from "@nestjs/common";
import { MSG_FORA_DO_AR, MSG_PAGAMENTO_FORA } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SLEEP } from "../../src/common/sleep";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login, type LoggedIn } from "../helpers/login";
import { CARTAO } from "../subscription/helpers";

const VALE = 3; // vale-dos-ecos, R$ 79,90
const NOITE = 20; // noite-sem-lua, R$ 79,90
const CPF = "529.982.247-25";

const CASOS = [
  { nome: "resilience_bug_user (ligado)", usuario: "resilience_bug_user", env: {}, bug: true },
  { nome: "qa_user (desligado)", usuario: "qa_user", env: {}, bug: false },
  {
    nome: "resilience_bug_user com BUGS_ENABLED=false (desligado)",
    usuario: "resilience_bug_user",
    env: { BUGS_ENABLED: "false" },
    bug: false,
  },
] as const;

describe.each(CASOS)("bugs de resiliência dos incidentes: $nome", ({ usuario, env, bug }) => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;
  const sleep = vi.fn(async (_ms: number) => {});

  beforeAll(async () => {
    app = await createTestApp({ env, configure: (b) => b.overrideProvider(SLEEP).useValue(sleep) });
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());

  let s: LoggedIn;
  beforeEach(async () => {
    await truncateAll(prisma);
    sleep.mockClear();
    s = await login(server, usuario);
  });

  const auth = () => ({ Authorization: `Bearer ${s.accessToken}` });
  const disparar = async (body: object) => {
    const r = await request(server).post("/api/test/incident").set(auth()).send(body);
    expect(r.status, r.text).toBe(201);
  };
  const encerrar = async () =>
    expect((await request(server).delete("/api/test/incident").set(auth())).status).toBe(204);
  const carrinho = () => request(server).get("/api/cart").set(auth());
  const conteudo = async () => {
    const { agora: _agora, ...resto } = (await carrinho()).body as Record<string, unknown>;
    return resto;
  };
  const add = async (jogo_id: number) =>
    expect((await request(server).post("/api/cart/items").set(auth()).send({ jogo_id })).status).toBe(201);
  const pedidos = async () =>
    (await request(server).get("/api/orders").set(auth())).body as { id: string; status: string }[];
  const checkout = (key: string) =>
    request(server)
      .post("/api/checkout")
      .set(auth())
      .set("Idempotency-Key", key)
      .send({
        comprador: { nome: "Ana Teste", cpf: CPF, email: "qa@exemplo.test" },
        pagamento: { tipo: "cartao", ...CARTAO, parcelas: 1 },
        total_esperado: 79.9,
      });

  it("INC_STATUS_500: no fora_do_ar, as ações que alteram dados dão 500 sem Retry-After (desligado: 503)", async () => {
    await disparar({ tipo: "fora_do_ar" });
    for (const r of [
      await request(server).post("/api/cart/items").set(auth()).send({ jogo_id: VALE }),
      await request(server).delete(`/api/cart/items/${VALE}`).set(auth()),
    ]) {
      expect(r.headers["content-type"]).toMatch(/application\/problem\+json/);
      if (bug) {
        expect(r.status, r.text).toBe(500);
        expect(r.body).toEqual({
          type: "about:blank",
          title: "Erro interno",
          status: 500,
          detail: "Erro interno.",
        });
        expect(r.headers["retry-after"]).toBeUndefined();
      } else {
        expect(r.status, r.text).toBe(503);
        expect(r.body).toMatchObject({ detail: MSG_FORA_DO_AR, motivo: "fora_do_ar" });
        expect(r.headers["retry-after"]).toBeDefined();
      }
    }
  });

  it("INC_STATUS_500: as leituras (GET) seguem com o 503 certo, ligado ou não", async () => {
    await disparar({ tipo: "fora_do_ar" });
    for (const r of [await carrinho(), await request(server).get("/api/auth/me").set(auth())]) {
      expect(r.status, r.text).toBe(503);
      expect(r.body).toMatchObject({
        title: "Serviço indisponível",
        detail: MSG_FORA_DO_AR,
        motivo: "fora_do_ar",
      });
      expect(Number(r.headers["retry-after"])).toBeGreaterThanOrEqual(1);
    }
  });

  it("INC_PEDIDO_FANTASMA: o 503 do pagamento cria um pedido recusado (desligado: nenhum)", async () => {
    await add(VALE);
    const antes = await conteudo();
    const pedidosAntes = await pedidos();
    await disparar({ tipo: "pagamento_fora" });

    const r = await checkout("k1");
    expect(r.status, r.text).toBe(503);
    expect(r.body).toMatchObject({
      title: "Serviço indisponível",
      detail: MSG_PAGAMENTO_FORA,
      motivo: "pagamento_fora",
    });
    expect(Number(r.headers["retry-after"])).toBeGreaterThanOrEqual(1);

    const depois = await pedidos();
    const novos = depois.filter((p) => !pedidosAntes.some((a) => a.id === p.id));
    expect(novos.map((p) => p.status)).toEqual(bug ? ["recusado"] : []);
    expect(await conteudo()).toEqual(antes);
  });

  it("INC_LENTIDAO_SEM_FIM: depois do fim, a próxima requisição ainda dorme (desligado: não)", async () => {
    await disparar({ tipo: "lentidao", atraso_ms: 1200 });
    await encerrar();
    sleep.mockClear();
    expect((await carrinho()).status).toBe(200);
    if (bug) expect(sleep).toHaveBeenCalledWith(1200);
    else expect(sleep).not.toHaveBeenCalled();
  });

  it("INC_CARRINHO_PERDIDO: depois do fora_do_ar, o carrinho esvazia, cupom incluso (desligado: 2 itens)", async () => {
    await add(VALE);
    await add(NOITE);
    const cupom = await request(server).post("/api/cart/coupon").set(auth()).send({ codigo: "BEMVINDO10" });
    expect(cupom.status, cupom.text).toBe(200);
    await disparar({ tipo: "fora_do_ar" });
    await encerrar();
    const c = (await carrinho()).body as { itens: unknown[]; cupom: { codigo: string } | null };
    expect(c.itens).toHaveLength(bug ? 0 : 2);
    expect(c.cupom?.codigo ?? null).toBe(bug ? null : "BEMVINDO10");
  });

  it("INC_CARRINHO_PERDIDO: manutenção encerrada ainda no aviso não esvazia o carrinho", async () => {
    await add(VALE);
    await add(NOITE);
    await disparar({ tipo: "manutencao", aviso_segundos: 30 });
    await encerrar();
    const itens = (await carrinho()).body.itens as unknown[];
    expect(itens).toHaveLength(2);
  });

  it("INC_RETRY_DUPLICA_PEDIDO: repetir o checkout cortado cria outro pedido pago (desligado: o mesmo)", async () => {
    await add(VALE);
    const antes = await pedidos();
    await disparar({ tipo: "queda_conexao" });
    await expect(checkout("k1").then((r) => r)).rejects.toThrow(/ECONNRESET|socket hang up/);
    const [cortado] = (await pedidos()).filter((p) => !antes.some((a) => a.id === p.id));
    expect(cortado?.status).toBe("pago");

    const r = await checkout("k1");
    const novos = (await pedidos()).filter((p) => !antes.some((a) => a.id === p.id));
    if (bug) {
      expect(r.status, r.text).toBe(201);
      expect(r.body.id).not.toBe(cortado!.id);
      expect(novos.map((p) => p.status)).toEqual(["pago", "pago"]);
    } else {
      expect(r.status, r.text).toBe(200);
      expect(r.body.id).toBe(cortado!.id);
      expect(novos).toHaveLength(1);
    }
  });
});
