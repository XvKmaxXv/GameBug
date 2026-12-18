import type { INestApplication } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import { addDays, brasiliaDay } from "@gamebug/shared";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CHECKOUT_BUGS } from "../src/bugs/definitions/checkout";
import { PROFILE_BUGS } from "../src/bugs/definitions/profile";
import { RESILIENCE_BUGS } from "../src/bugs/definitions/resilience";
import { RENTAL_BUGS } from "../src/bugs/definitions/rental";
import { SUBSCRIPTION_BUGS } from "../src/bugs/definitions/subscription";
import { DEFINITIONS } from "../src/bugs/definitions";
import { SLEEP } from "../src/common/sleep";
import { GAMES } from "../src/catalog/data/games";
import { REALTIME_TIMINGS } from "../src/notifications/realtime-hub";
import { PrismaService } from "../src/prisma/prisma.service";
import { CurrentSessionGuard } from "../src/sessions/current-session.guard";
import { createTestApp } from "./helpers/create-test-app";
import { truncateAll } from "./helpers/db";
import { login } from "./helpers/login";
import { fixarMeioDia } from "./helpers/meio-dia";
import { fakeSessionGuard } from "./helpers/session-auth";
import { CARTAO, CARTAO_RECUSA_RENOVACAO, acesso, brt, cliente, relogio } from "./subscription/helpers";

/** O canal em tempo real (`text/event-stream`), que não termina sozinho. */
const CANAL = "/api/notifications/stream";

const SEGREDO = "BUG_SECRETO_X";
const PROIBIDOS = [SEGREDO, "activeBugs", "active_bugs"];

function semVazamento(rotulo: string, r: request.Response) {
  const partes = [r.text ?? "", JSON.stringify(r.headers), JSON.stringify(r.headers["set-cookie"] ?? [])];
  for (const proibido of PROIBIDOS) {
    for (const parte of partes) expect(parte, `${rotulo} vazou "${proibido}"`).not.toContain(proibido);
  }
}

describe("nenhuma rota pública vaza código de bug", () => {
  let app: INestApplication;
  const auth = fakeSessionGuard(() => app);

  beforeAll(async () => {
    app = await createTestApp({
      configure: (b) => b.overrideGuard(CurrentSessionGuard).useValue(auth.guard),
    });
    const prisma = app.get(PrismaService);
    await truncateAll(prisma);
    auth.use(
      await prisma.testSession.create({
        data: {
          username: "chaos_user",
          seed: "abc123",
          activeBugs: [SEGREDO],
          nonce: "fedcba9876543210",
          lastSeenAt: new Date(),
        },
      }),
    );
  });
  afterAll(async () => app.close());

  it("nenhuma rota pública vaza código de bug", async () => {
    const server = app.getHttpServer();
    const schema = (await request(server).get("/api/openapi.json")).body as {
      paths: Record<string, Record<string, unknown>>;
    };

    // Parâmetros de rota ganham valores de exemplo (um UUID qualquer basta: a resposta 404 também é conferida).
    const VALORES: Record<string, string> = { "{id}": "6f1f8c55-6a0e-4f5e-9d6b-1c2d3e4f5a6b" };
    const rotasGet = Object.entries(schema.paths)
      // O canal em tempo real fica aberto e não termina: fica de fora da varredura.
      .filter(([path, ops]) => "get" in ops && !path.startsWith("/api/admin") && path !== CANAL)
      .map(([path]) => path.replace(/\{[^}]+\}/g, (p) => VALORES[p] ?? p));
    expect(rotasGet.length).toBeGreaterThan(0);
    expect(
      rotasGet.some((p) => p.includes("{")),
      "rotas com parâmetro precisam de valores no teste",
    ).toBe(false);

    for (const path of [...rotasGet, "/api/docs", "/api/redoc", "/api/openapi.json"]) {
      semVazamento(`GET ${path}`, await request(server).get(path));
    }

    const rotasDeTeste: [string, object][] = [
      ["/api/test/clock/advance", { dias: 1 }],
      ["/api/test/clock/advance", { dias: -1 }],
      ["/api/test/clock/reset", {}],
      ["/api/test/reset", {}],
    ];
    for (const [path, body] of rotasDeTeste) {
      semVazamento(`POST ${path}`, await request(server).post(path).send(body));
    }
  });

  it("o openapi.json público não cita o admin nem nenhum código de bug do catálogo", async () => {
    const texto = (await request(app.getHttpServer()).get("/api/openapi.json")).text;
    expect(texto.length).toBeGreaterThan(0);
    expect(texto).not.toContain("/api/admin");
    expect(texto).not.toContain("gb_admin");
    for (const bug of DEFINITIONS) expect(texto, `openapi.json cita ${bug.code}`).not.toContain(bug.code);
  });

  it("GET /api/admin/bugs sem o cookie do admin devolve só o 401, sem código de bug", async () => {
    const r = await request(app.getHttpServer()).get("/api/admin/bugs");
    expect(r.status).toBe(401);
    for (const bug of DEFINITIONS) expect(r.text, `401 cita ${bug.code}`).not.toContain(bug.code);
  });
});

describe("rotas da compra não vazam código de bug nem sintoma (checkout_bug_user, com os 12 bugs)", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(app.get(PrismaService));
  });
  afterAll(async () => app.close());

  it("carrinho, cupom, checkout, pedidos, Pix e biblioteca", async () => {
    const server = app.getHttpServer();
    const { accessToken } = await login(server, "checkout_bug_user");
    const auth = (r: request.Test) => r.set("Authorization", `Bearer ${accessToken}`);
    const proibidos = ["CHK_", ...CHECKOUT_BUGS.map((b) => b.code), ...CHECKOUT_BUGS.map((b) => b.symptom)];
    const confere = (rotulo: string, r: request.Response) => {
      const partes = [r.text ?? "", JSON.stringify(r.headers)];
      for (const proibido of proibidos)
        for (const parte of partes) expect(parte, `${rotulo} vazou "${proibido}"`).not.toContain(proibido);
      return r;
    };

    confere("GET /api/cart", await auth(request(server).get("/api/cart")));
    confere("POST /api/cart/items", await auth(request(server).post("/api/cart/items")).send({ jogo_id: 3 }));
    confere(
      "POST /api/cart/items 422",
      await auth(request(server).post("/api/cart/items")).send({ jogo_id: "x" }),
    );
    confere(
      "POST /api/cart/items jogo comprado",
      await auth(request(server).post("/api/cart/items")).send({ jogo_id: 23 }),
    );
    confere(
      "POST /api/cart/coupon",
      await auth(request(server).post("/api/cart/coupon")).send({ codigo: "BEMVINDO10" }),
    );
    confere(
      "POST /api/cart/coupon inválido",
      await auth(request(server).post("/api/cart/coupon")).send({ codigo: "NAOEXISTE" }),
    );
    const carrinho = confere("GET /api/cart", await auth(request(server).get("/api/cart")));
    expect(carrinho.status).toBe(200);
    // O jogo 23 já é da biblioteca: com o CHK_ACEITA_JOGO_COMPRADO, entra no carrinho.
    expect((carrinho.body.itens as { jogo_id: number }[]).map((i) => i.jogo_id)).toEqual([3, 23]);
    const pagamento = {
      tipo: "cartao",
      numero: "4111 1111 1111 1111",
      nome: "ANA TESTE",
      validade: "01/20",
      cvv: "123",
      parcelas: 1,
    };
    const comprador = { nome: "Ana Teste", cpf: "529.982.247-25", email: `bug+${randomUUID()}@exemplo.test` };
    const pedido = confere(
      "POST /api/checkout",
      await auth(request(server).post("/api/checkout"))
        .set("Idempotency-Key", randomUUID())
        .send({ comprador, pagamento, total_esperado: carrinho.body.total }),
    );
    // 200 e não 201: o checkout_bug_user também tem o CHK_STATUS_201_VIRA_200.
    expect(pedido.status).toBe(200);
    expect(pedido.body.id).toEqual(expect.any(String));
    confere("POST /api/checkout 422", await auth(request(server).post("/api/checkout")).send({}));
    confere("DELETE /api/cart/coupon", await auth(request(server).delete("/api/cart/coupon")));
    confere("DELETE /api/cart/items/3", await auth(request(server).delete("/api/cart/items/3")));
    confere("GET /api/orders", await auth(request(server).get("/api/orders")));
    confere("GET /api/library", await auth(request(server).get("/api/library")));
    const id = pedido.body.id as string;
    const detalhe = confere("GET /api/orders/{id}", await auth(request(server).get(`/api/orders/${id}`)));
    expect(detalhe.status).toBe(200);
    confere("POST pix/confirm", await auth(request(server).post(`/api/orders/${id}/pix/confirm`)));
  }, 30_000);
});

describe("rotas do aluguel não vazam código de bug nem sintoma (rental_bug_user, com os 12 bugs)", () => {
  let app: INestApplication;
  const sleep = async () => {};
  beforeAll(async () => {
    // Relógio fixo ao meio-dia de Brasília: o aluguel inicial do rental_bug_user vence às 21:00.
    fixarMeioDia();
    // O SLEEP é trocado: o RNT_LISTA_LENTA ficaria 6 s em GET /api/rentals.
    app = await createTestApp({ configure: (b) => b.overrideProvider(SLEEP).useValue(sleep) });
    await truncateAll(app.get(PrismaService));
  });
  afterAll(async () => {
    vi.useRealTimers();
    await app.close();
  });

  it("alugar, trocar o período, renovar, checkout, lista, Jogar e biblioteca", async () => {
    const server = app.getHttpServer();
    const { accessToken } = await login(server, "rental_bug_user");
    const auth = (r: request.Test) => r.set("Authorization", `Bearer ${accessToken}`);
    const proibidos = ["RNT_", ...RENTAL_BUGS.map((b) => b.code), ...RENTAL_BUGS.map((b) => b.symptom)];
    const confere = (rotulo: string, r: request.Response, status: number) => {
      expect(r.status, `${rotulo} respondeu ${r.status}: ${r.text}`).toBe(status);
      const partes = [r.text ?? "", JSON.stringify(r.headers)];
      for (const proibido of proibidos)
        for (const parte of partes) expect(parte, `${rotulo} vazou "${proibido}"`).not.toContain(proibido);
      return r;
    };
    const idDe = (slug: string) => GAMES.findIndex((g) => g.slug === slug) + 1;
    const hoje = brasiliaDay(new Date((await auth(request(server).get("/api/cart"))).body.agora as string));

    // Alugar (início de ontem: aceito com o RNT_INICIO_PASSADO) e comprar um jogo.
    confere(
      "POST /api/cart/items aluguel",
      await auth(request(server).post("/api/cart/items")).send({
        jogo_id: idDe("vale-dos-ecos"),
        tipo: "aluguel",
        dias: 14,
        inicio: addDays(hoje, -1),
      }),
      201,
    );
    confere(
      "POST /api/cart/items compra",
      await auth(request(server).post("/api/cart/items")).send({ jogo_id: idDe("pista-neon") }),
      201,
    );
    confere(
      "POST /api/cart/items 422",
      await auth(request(server).post("/api/cart/items")).send({
        jogo_id: idDe("estrela-de-ferro"),
        tipo: "aluguel",
      }),
      422,
    );
    confere(
      "PATCH /api/cart/items/{jogo_id}",
      await auth(request(server).patch(`/api/cart/items/${idDe("vale-dos-ecos")}`)).send({ dias: 7 }),
      200,
    );
    confere(
      "PATCH /api/cart/items/{jogo_id} 404",
      await auth(request(server).patch("/api/cart/items/9999")).send({ dias: 7 }),
      404,
    );

    // Renovar o aluguel ativo inicial.
    const lista = confere("GET /api/library", await auth(request(server).get("/api/library")), 200);
    const alugados = lista.body.alugados as { id: string; slug: string }[];
    const noite = alugados.find((r) => r.slug === "noite-sem-lua")!;
    confere(
      "POST /api/rentals/{id}/renew",
      await auth(request(server).post(`/api/rentals/${noite.id}/renew`)).send({ dias: 7 }),
      201,
    );
    confere(
      "POST /api/rentals/{id}/renew 404",
      await auth(request(server).post(`/api/rentals/${randomUUID()}/renew`)).send({ dias: 7 }),
      404,
    );
    confere(
      "POST /api/rentals/{id}/renew 422",
      await auth(request(server).post(`/api/rentals/${noite.id}/renew`)).send({ dias: 5 }),
      422,
    );
    confere(
      "POST /api/cart/coupon",
      await auth(request(server).post("/api/cart/coupon")).send({ codigo: "BEMVINDO10" }),
      200,
    );

    // Checkout.
    const carrinho = confere("GET /api/cart", await auth(request(server).get("/api/cart")), 200);
    const pedido = confere(
      "POST /api/checkout",
      await auth(request(server).post("/api/checkout"))
        .set("Idempotency-Key", randomUUID())
        .send({
          comprador: { nome: "Ana Teste", cpf: "529.982.247-25", email: `bug+${randomUUID()}@exemplo.test` },
          pagamento: {
            tipo: "cartao",
            numero: "4111 1111 1111 1111",
            nome: "ANA TESTE",
            validade: "12/30",
            cvv: "123",
            parcelas: 1,
          },
          total_esperado: carrinho.body.total,
        }),
      201,
    );
    confere("GET /api/orders/{id}", await auth(request(server).get(`/api/orders/${pedido.body.id}`)), 200);

    // Lista, detalhe, Jogar e biblioteca.
    const rentals = confere("GET /api/rentals", await auth(request(server).get("/api/rentals")), 200);
    const lidos = rentals.body as { id: string; slug: string; dias_restantes: number }[];
    expect(Array.isArray(rentals.body)).toBe(true);
    // Âncora: os bugs estão mesmo ligados (RNT_DIAS_RESTANTES_NEGATIVO devolve negativo em GET /api/rentals).
    expect(lidos.some((r) => r.dias_restantes < 0)).toBe(true);
    expect(lidos.length).toBeGreaterThanOrEqual(3);
    confere("GET /api/rentals/{id}", await auth(request(server).get(`/api/rentals/${lidos[0]!.id}`)), 200);
    confere(
      "GET /api/rentals/{id} 404",
      await auth(request(server).get(`/api/rentals/${randomUUID()}`)),
      404,
    );
    // O aluguel expirado joga (RNT_EXPIRADO_JOGA); jogo sem acesso dá 404.
    confere(
      "POST /api/library/{jogo_id}/play expirado",
      await auth(request(server).post(`/api/library/${idDe("reino-de-quartzo")}/play`)),
      200,
    );
    confere(
      "POST /api/library/{jogo_id}/play sem acesso",
      await auth(request(server).post(`/api/library/${idDe("estrela-de-ferro")}/play`)),
      404,
    );
    confere("GET /api/library", await auth(request(server).get("/api/library")), 200);
    confere(
      "GET /api/games/{id}",
      await auth(request(server).get(`/api/games/${idDe("noite-sem-lua")}`)),
      200,
    );
  }, 30_000);
});

describe("rotas da assinatura não vazam código de bug nem sintoma (subscription_bug_user, com os 12 bugs)", () => {
  let app: INestApplication;
  afterEach(() => vi.useRealTimers());
  beforeAll(async () => {
    // O SLEEP é trocado: o SUB_ASSINAR_LENTO atrasaria cada assinatura em 6 s.
    const sleep = () => Promise.resolve();
    app = await createTestApp({ configure: (b) => b.overrideProvider(SLEEP).useValue(sleep) });
    await truncateAll(app.get(PrismaService));
  });
  afterAll(async () => app.close());

  it("assinar, mudar de plano, cancelar, reativar, cartão, Pagar agora, histórico, Jogar, biblioteca e detalhe", async () => {
    const server = app.getHttpServer();
    const em = relogio(app.get(PrismaService));
    const l = await login(server, "subscription_bug_user");
    const sub = cliente(server, l.accessToken);
    const jogos = acesso(server, l.accessToken);
    const ir = (local: string) => em(l.sessionId, brt(local));
    const proibidos = [
      "SUB_",
      ...SUBSCRIPTION_BUGS.map((b) => b.code),
      ...SUBSCRIPTION_BUGS.map((b) => b.symptom),
    ];
    const confere = (rotulo: string, r: request.Response, status: number) => {
      expect(r.status, `${rotulo} respondeu ${r.status}: ${r.text}`).toBe(status);
      const partes = [r.text ?? "", JSON.stringify(r.headers)];
      for (const proibido of proibidos)
        for (const parte of partes) expect(parte, `${rotulo} vazou "${proibido}"`).not.toContain(proibido);
      return r;
    };
    const rally = GAMES.find((g) => g.slug === "rally-das-dunas")!.id;
    const reino = GAMES.find((g) => g.slug === "reino-de-quartzo")!;

    await ir("2027-12-05T12:00:00");
    confere("GET /api/plans", await sub.plans(), 200);
    confere("GET /api/subscription sem assinatura", await sub.get(), 404);
    confere("POST /api/subscription 422", await sub.assinar({ plano: "ouro" }), 422);
    confere(
      "POST /api/subscription",
      await sub.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO_RECUSA_RENOVACAO }),
      201,
    );
    confere(
      "POST /api/subscription duplicada",
      await sub.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO }),
      409,
    );
    confere("GET /api/subscription", await sub.get(), 200);
    confere("PATCH /api/subscription upgrade", await sub.mudar("premium"), 200);
    confere("PATCH /api/subscription downgrade", await sub.mudar("basico"), 200);
    confere("PATCH /api/subscription mesmo plano", await sub.mudar("basico"), 409);
    confere("POST /api/library/{id}/play", await jogos.jogar(rally), 200);
    confere("POST /api/library/{id}/play fora do plano", await jogos.jogar(reino.id), 403);
    confere("GET /api/library", await jogos.biblioteca(), 200);
    confere("GET /api/games/{id}", await jogos.detalhe(String(rally)), 200);
    confere("DELETE /api/subscription", await sub.cancelar(), 200);
    confere("DELETE /api/subscription repetido", await sub.cancelar(), 409);
    confere("POST /api/subscription/reactivate", await sub.reativar(), 200);
    confere("POST /api/subscription/retry sem pendência", await sub.pagar(), 409);
    confere("PUT /api/subscription/card 422", await sub.cartao({ ...CARTAO, validade: "01/20" }), 422);

    // A renovação recusa no cartão salvo (…0341): pendente, "Pagar agora" recusa e o cartão novo paga.
    await ir("2028-01-06T10:00:00");
    const pendente = confere("GET /api/subscription pendente", await sub.get(), 200);
    expect(pendente.body.status).toBe("pendente");
    confere("POST /api/subscription/retry recusado", await sub.pagar(), 402);
    // Âncora: o SUB_RECUSA_MANTEM_ACESSO está ligado (pendente ainda joga: 200, e não 403).
    confere("POST /api/library/{id}/play pendente", await jogos.jogar(rally), 200);
    confere("PUT /api/subscription/card", await sub.cartao(CARTAO), 200);
    confere("GET /api/subscription/charges", await sub.cobrancas(), 200);
  }, 30_000);

  it("teste grátis: assinar, ler, os planos, cancelar no teste e assinar de novo", async () => {
    const server = app.getHttpServer();
    const l = await login(server, "subscription_bug_user");
    const sub = cliente(server, l.accessToken);
    const jogos = acesso(server, l.accessToken);
    const proibidos = [
      "SUB_",
      ...SUBSCRIPTION_BUGS.map((b) => b.code),
      ...SUBSCRIPTION_BUGS.map((b) => b.symptom),
    ];
    const confere = (rotulo: string, r: request.Response, status: number) => {
      expect(r.status, `${rotulo} respondeu ${r.status}: ${r.text}`).toBe(status);
      const partes = [r.text ?? "", JSON.stringify(r.headers)];
      for (const proibido of proibidos)
        for (const parte of partes) expect(parte, `${rotulo} vazou "${proibido}"`).not.toContain(proibido);
      return r;
    };
    const rally = GAMES.find((g) => g.slug === "rally-das-dunas")!.id;

    confere(
      "POST /api/subscription teste grátis",
      await sub.assinar({ plano: "basico", teste_gratis: true, cartao: CARTAO }),
      201,
    );
    expect((await sub.get()).body.status).toBe("teste");
    confere("GET /api/subscription em teste", await sub.get(), 200);
    confere("GET /api/plans em teste", await sub.plans(), 200);
    confere("POST /api/library/{id}/play em teste", await jogos.jogar(rally), 200);
    confere("GET /api/subscription/charges em teste", await sub.cobrancas(), 200);
    confere("DELETE /api/subscription no teste", await sub.cancelar(), 200);
    confere("GET /api/subscription cancelada no teste", await sub.get(), 200);
    // De novo com teste grátis: o status depende do estado e dos bugs do pacote; aqui só importa não vazar.
    const deNovo = await sub.assinar({ plano: "premium", teste_gratis: true, cartao: CARTAO });
    confere("POST /api/subscription teste de novo", deNovo, deNovo.status);
    expect([201, 409]).toContain(deNovo.status);
  }, 30_000);
});

describe("rotas da área do usuário não vazam código de bug nem sintoma (profile_bug_user, com os 12 bugs)", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(app.get(PrismaService));
  });
  afterAll(async () => app.close());

  it("perfil, preferências, avatar, histórico, lista de desejos, detalhe, catálogo, home e me", async () => {
    const server = app.getHttpServer();
    const { accessToken } = await login(server, "profile_bug_user");
    const auth = (r: request.Test) => r.set("Authorization", `Bearer ${accessToken}`);
    const proibidos = ["PRF_", ...PROFILE_BUGS.map((b) => b.code), ...PROFILE_BUGS.map((b) => b.symptom)];
    const confere = (rotulo: string, r: request.Response, status: number) => {
      expect(r.status, `${rotulo} respondeu ${r.status}: ${r.text}`).toBe(status);
      const partes = [r.text ?? "", JSON.stringify(r.headers)];
      for (const proibido of proibidos)
        for (const parte of partes) expect(parte, `${rotulo} vazou "${proibido}"`).not.toContain(proibido);
      return r;
    };
    const png = (tamanho: number) => {
      const b = Buffer.alloc(tamanho);
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
      return b;
    };
    const envia = (tamanho: number) =>
      auth(request(server).post("/api/profile/avatar")).attach("arquivo", png(tamanho), {
        filename: "a.png",
        contentType: "image/png",
      });

    // Perfil e preferências.
    confere("GET /api/profile", await auth(request(server).get("/api/profile")), 200);
    confere(
      "PATCH /api/profile",
      await auth(request(server).patch("/api/profile")).send({ nome_exibicao: "A", bio: "Testo tudo." }),
      200,
    );
    confere(
      "PATCH /api/profile preferência",
      await auth(request(server).patch("/api/profile")).send({ preferencias: { avisos: false } }),
      200,
    );
    confere(
      "PATCH /api/profile 422",
      await auth(request(server).patch("/api/profile")).send({ bio: "x".repeat(161) }),
      422,
    );
    confere("GET /api/profile", await auth(request(server).get("/api/profile")), 200);

    // Avatar: sem foto, 3 MB (aceito com o PRF_AVATAR_SEM_LIMITE), 6 MB (422), 11 MB (413).
    confere("GET /api/profile/avatar 404", await auth(request(server).get("/api/profile/avatar")), 404);
    confere("POST avatar 3 MB", await envia(3 * 1_048_576), 200);
    confere("POST avatar 6 MB", await envia(6 * 1_048_576), 422);
    confere("POST avatar 11 MB", await envia(11 * 1_048_576), 413);
    confere("GET /api/profile/avatar", await auth(request(server).get("/api/profile/avatar")), 200);
    confere("DELETE /api/profile/avatar", await auth(request(server).delete("/api/profile/avatar")), 204);

    // Histórico.
    confere("GET /api/profile/history", await auth(request(server).get("/api/profile/history")), 200);
    confere(
      "GET /api/profile/history valor",
      await auth(request(server).get("/api/profile/history?ordem=valor&direcao=asc&pagina=2")),
      200,
    );
    confere(
      "GET /api/profile/history 422",
      await auth(request(server).get("/api/profile/history?ordem=x")),
      422,
    );

    // Lista de desejos: adicionar (duplicado aceito com o PRF_DESEJO_DUPLICADO), reordenar, remover.
    const add = (id: number) => auth(request(server).post("/api/wishlist")).send({ jogo_id: id });
    confere("POST /api/wishlist", await add(3), 201);
    confere("POST /api/wishlist", await add(5), 201);
    confere("POST /api/wishlist", await add(7), 201);
    confere("POST /api/wishlist 404", await add(9999), 404);
    confere("POST /api/wishlist 422", await auth(request(server).post("/api/wishlist")).send({}), 422);
    const lista = confere("GET /api/wishlist", await auth(request(server).get("/api/wishlist")), 200);
    const ids = (lista.body as { jogo_id: number }[]).map((i) => i.jogo_id);
    confere(
      "PUT /api/wishlist/order",
      await auth(request(server).put("/api/wishlist/order")).send({ jogo_ids: [...ids].reverse() }),
      200,
    );
    confere(
      "PUT /api/wishlist/order 422",
      await auth(request(server).put("/api/wishlist/order")).send({ jogo_ids: [1] }),
      422,
    );
    confere("DELETE /api/wishlist/3", await auth(request(server).delete("/api/wishlist/3")), 204);
    confere("DELETE /api/wishlist/3 404", await auth(request(server).delete("/api/wishlist/3")), 404);

    // Detalhe, catálogo, home e me.
    confere("GET /api/games/{id}", await auth(request(server).get("/api/games/5")), 200);
    confere("GET /api/games", await auth(request(server).get("/api/games")), 200);
    confere("GET /api/home", await auth(request(server).get("/api/home")), 200);
    confere("GET /api/auth/me", await auth(request(server).get("/api/auth/me")), 200);
  }, 60_000);
});

describe("notificações e incidentes não vazam código de bug nem sintoma (resilience_bug_user, com os 12 bugs)", () => {
  let app: INestApplication;
  let base: string;
  beforeAll(async () => {
    app = await createTestApp({
      configure: (b) =>
        b
          .overrideProvider(SLEEP)
          .useValue(async () => {})
          .overrideProvider(REALTIME_TIMINGS)
          .useValue({ tickMs: 50, pingMs: 100 }),
    });
    await app.listen(0, "127.0.0.1");
    base = `http://127.0.0.1:${((app.getHttpServer() as HttpServer).address() as AddressInfo).port}`;
    await truncateAll(app.get(PrismaService));
  });
  afterAll(async () => app.close());

  it("notificações, incidentes, 503/500 e o canal em tempo real", async () => {
    const server = app.getHttpServer();
    const l = await login(server, "resilience_bug_user");
    const auth = (r: request.Test) => r.set("Authorization", `Bearer ${l.accessToken}`);
    const proibidos = [
      "INC_",
      "NTF_",
      ...RESILIENCE_BUGS.map((b) => b.code),
      ...RESILIENCE_BUGS.map((b) => b.symptom),
    ];
    const vazou = (rotulo: string, texto: string) => {
      for (const proibido of proibidos)
        expect(texto, `${rotulo} vazou "${proibido}"`).not.toContain(proibido);
    };
    const confere = (rotulo: string, r: request.Response, status: number) => {
      expect(r.status, `${rotulo} respondeu ${r.status}: ${r.text}`).toBe(status);
      vazou(rotulo, `${r.text ?? ""}${JSON.stringify(r.headers)}`);
      return r;
    };
    const inicia = (body: object) => auth(request(server).post("/api/test/incident")).send(body);
    const encerra = async () =>
      confere("DELETE /api/test/incident", await auth(request(server).delete("/api/test/incident")), 204);
    const compra = async (jogo_id: number) => {
      confere(
        "POST /api/cart/items",
        await auth(request(server).post("/api/cart/items")).send({ jogo_id }),
        201,
      );
      const total = (await auth(request(server).get("/api/cart"))).body.total as number;
      return auth(request(server).post("/api/checkout"))
        .set("Idempotency-Key", randomUUID())
        .send({
          comprador: { nome: "Ana Teste", cpf: "529.982.247-25", email: "ana@exemplo.test" },
          pagamento: { tipo: "cartao", ...CARTAO, parcelas: 1 },
          total_esperado: total,
        });
    };

    // Incidentes: criar, conflito, corpo inválido, estado.
    confere("POST /api/test/incident", await inicia({ tipo: "fora_do_ar", segundos: 60 }), 201);
    confere("POST /api/test/incident 409", await inicia({ tipo: "fora_do_ar" }), 409);
    confere("GET /api/test/incident", await auth(request(server).get("/api/test/incident")), 200);
    // fora_do_ar com o INC_STATUS_500: a ação que altera dados dá o 500 sem motivo; a leitura, o 503.
    const queda = confere(
      "POST /api/cart/items 500",
      await auth(request(server).post("/api/cart/items")).send({ jogo_id: 3 }),
      500,
    );
    expect(queda.headers["retry-after"], "âncora: o INC_STATUS_500 está ligado").toBeUndefined();
    const leitura = confere("GET /api/cart 503", await auth(request(server).get("/api/cart")), 503);
    expect(leitura.body.motivo).toBe("fora_do_ar");
    await encerra();
    confere("POST /api/test/incident 422", await inicia({ tipo: "lentidao", aviso_segundos: 5 }), 422);
    confere("POST /api/test/incident 422 extra", await inicia({ tipo: "fora_do_ar", x: 1 }), 422);

    // Pagamento fora: o 503 do checkout (com o INC_PEDIDO_FANTASMA) e do Pix.
    confere("POST /api/test/incident", await inicia({ tipo: "pagamento_fora", segundos: 60 }), 201);
    const fora = confere("POST /api/checkout 503", await compra(3), 503);
    expect(fora.body.motivo).toBe("pagamento_fora");
    confere(
      "POST /api/orders/{id}/pix/confirm 503",
      await auth(request(server).post(`/api/orders/${randomUUID()}/pix/confirm`)),
      503,
    );
    await encerra();

    // Lentidão (o SLEEP é trocado): as respostas saem, atrasadas.
    confere("POST /api/test/incident lentidao", await inicia({ tipo: "lentidao", segundos: 60 }), 201);
    confere("GET /api/cart com lentidão", await auth(request(server).get("/api/cart")), 200);
    confere(
      "GET /api/test/incident com lentidão",
      await auth(request(server).get("/api/test/incident")),
      200,
    );
    await encerra();

    // Queda da conexão: a ação que altera dados fica sem resposta; o que vem depois responde.
    confere("POST /api/test/incident queda", await inicia({ tipo: "queda_conexao", segundos: 60 }), 201);
    await expect(auth(request(server).post("/api/cart/items")).send({ jogo_id: 3 })).rejects.toThrow();
    confere("GET /api/cart depois da queda", await auth(request(server).get("/api/cart")), 200);
    confere(
      "GET /api/test/incident depois da queda",
      await auth(request(server).get("/api/test/incident")),
      200,
    );
    confere("GET /api/notifications", await auth(request(server).get("/api/notifications")), 200);

    // Canal: abre, gera uma notificação (compra aprovada), lê o que chegar e fecha.
    const abort = new AbortController();
    try {
      const canal = await fetch(`${base}/api/notifications/stream`, {
        headers: { Cookie: l.cookies.join("; ") },
        signal: abort.signal,
      });
      expect(canal.status).toBe(200);
      vazou("GET /api/notifications/stream (cabeçalhos)", JSON.stringify([...canal.headers]));
      const compraOk = await compra(11);
      expect(compraOk.status, compraOk.text).toBe(201);
      confere("GET /api/notifications", await auth(request(server).get("/api/notifications")), 200);
      const reader = canal.body!.getReader();
      const decoder = new TextDecoder();
      let lido = "";
      const limite = Date.now() + 3000;
      while (!lido.includes("event: notificacao") && Date.now() < limite) {
        const { done, value } = await reader.read();
        if (done) break;
        lido += decoder.decode(value, { stream: true });
      }
      expect(lido, "o canal entregou a notificação").toContain("event: notificacao");
      vazou("GET /api/notifications/stream", lido);
    } finally {
      abort.abort();
    }
  }, 30_000);
});
