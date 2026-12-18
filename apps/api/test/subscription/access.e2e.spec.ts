import type { INestApplication } from "@nestjs/common";
import { type Library, librarySchema } from "@gamebug/shared";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GAMES } from "../../src/catalog/data/games";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";
import { CARTAO, CARTAO_RECUSA_RENOVACAO, acesso, brt, cliente, relogio } from "./helpers";

type Server = Parameters<typeof request>[0];

const idDe = (slug: string) => GAMES.find((g) => g.slug === slug)!.id;
const RALLY = idDe("rally-das-dunas"); // Básico e Premium, nunca alugado
const CAVALEIROS = idDe("cavaleiros-da-aurora"); // só Premium
const ESTRELA = idDe("estrela-de-ferro"); // nenhum plano
const NOITE = idDe("noite-sem-lua"); // aluguel inicial ativo, Básico e Premium
const ARENA = idDe("arena-de-gelo"); // comprado, só Premium
const REINO = idDe("reino-de-quartzo"); // aluguel inicial expirado, nenhum plano

const ASSINE_BASICO = "Assine o plano Básico para jogar.";
const ASSINE_PREMIUM = "Assine o plano Premium para jogar.";
const JOGO_DO_PREMIUM = "Este jogo está no plano Premium.";
const PENDENTE = "Sua assinatura está com pagamento pendente.";
const INCLUSO = "Este jogo está incluso na sua assinatura.";

/** Jogos de um plano em ordem de nome (o oráculo do `do_plano`). */
const jogosDoPlano = (plano: "basico" | "premium") =>
  GAMES.filter((g) => g.planos.includes(plano))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }))
    .map((g) => ({ jogo_id: g.id, slug: g.slug, nome: g.nome }));

describe("acesso pelo plano e cruzamentos (qa_user)", () => {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  let em: ReturnType<typeof relogio>;

  const entrar = async () => {
    const l = await login(server, "qa_user");
    return {
      ...cliente(server, l.accessToken),
      ...acesso(server, l.accessToken),
      ir: (local: string) => em(l.sessionId, brt(local)),
    };
  };
  const negado = (r: request.Response, status: number, detail: string) => {
    expect(r.status, r.text).toBe(status);
    expect(r.body.detail).toBe(detail);
  };

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  afterEach(() => vi.useRealTimers());
  beforeEach(async () => {
    await truncateAll(prisma);
    em = relogio(prisma);
  });

  it("sem assinatura: Jogar pede o menor plano; fora de planos → 404; do_plano vazio", async () => {
    const c = await entrar();
    await c.ir("2027-12-05T12:00:00");
    negado(await c.jogar(RALLY), 403, ASSINE_BASICO);
    negado(await c.jogar(CAVALEIROS), 403, ASSINE_PREMIUM);
    negado(await c.jogar(ESTRELA), 404, "Este jogo não está na sua biblioteca.");
    const lib = await c.biblioteca();
    expect(lib.body.do_plano).toEqual({ acesso: false, jogos: [] });
    expect((await c.detalhe("rally-das-dunas")).body.incluso_na_assinatura).toBe(false);
    // O aluguel de um jogo de plano sem assinatura é permitido.
    expect((await c.alugar(RALLY)).status).toBe(201);
  });

  it("Básico em teste: abre os jogos do plano, nega os do Premium, do_plano com 10 e o detalhe incluso", async () => {
    const c = await entrar();
    await c.ir("2027-12-05T12:00:00");
    expect((await c.assinar({ plano: "basico", teste_gratis: true, cartao: CARTAO })).status).toBe(201);

    const ok = await c.jogar(RALLY);
    expect(ok.status, ok.text).toBe(200);
    expect(ok.body.jogo).toBe("Rally das Dunas");
    negado(await c.jogar(CAVALEIROS), 403, JOGO_DO_PREMIUM);
    negado(await c.jogar(ESTRELA), 404, "Este jogo não está na sua biblioteca.");

    const lib = await c.biblioteca();
    expect(librarySchema.safeParse(lib.body).success).toBe(true);
    const doPlano = (lib.body as Library).do_plano;
    expect(doPlano.acesso).toBe(true);
    expect(doPlano.jogos).toHaveLength(10);
    expect(doPlano.jogos).toEqual(jogosDoPlano("basico"));

    expect((await c.detalhe("rally-das-dunas")).body.incluso_na_assinatura).toBe(true);
    expect((await c.detalhe("cavaleiros-da-aurora")).body.incluso_na_assinatura).toBe(false);
    expect((await c.detalhe("estrela-de-ferro")).body.incluso_na_assinatura).toBe(false);
  });

  it("detalhe sem login: incluso_na_assinatura false", async () => {
    const r = await request(server).get("/api/games/rally-das-dunas");
    expect(r.status).toBe(200);
    expect(r.body.incluso_na_assinatura).toBe(false);
  });

  it("alugar jogo incluso → 409 no carrinho, na renovação e no checkout; o aluguel ativo continua", async () => {
    const c = await entrar();
    await c.ir("2027-12-05T12:00:00");
    // Aluguel posto no carrinho antes de assinar.
    expect((await c.alugar(RALLY)).status).toBe(201);
    expect((await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO })).status).toBe(201);

    negado(await c.pagar(), 409, INCLUSO);
    expect((await c.carrinho()).body.itens).toHaveLength(1);
    expect(await prisma.order.count({ where: { items: { some: { gameId: RALLY } } } })).toBe(0);

    expect((await c.remover(RALLY)).status).toBe(200);
    negado(await c.alugar(RALLY), 409, INCLUSO);

    // Noite sem Lua: aluguel inicial ativo, e o jogo está no Básico.
    const lib = (await c.biblioteca()).body as Library;
    const noite = lib.alugados.find((a) => a.jogo_id === NOITE)!;
    expect(noite.status).toBe("ativo");
    negado(await c.renovar(noite.id), 409, INCLUSO);
    expect((await c.jogar(NOITE)).status).toBe(200);

    // Jogo fora do plano continua alugável.
    expect((await c.alugar(ESTRELA)).status).toBe(201);
  });

  it("renovação posta no carrinho antes de assinar: o checkout dá 409 e o aluguel não é estendido", async () => {
    const c = await entrar();
    await c.ir("2027-12-05T12:00:00");
    const antes = ((await c.biblioteca()).body as Library).alugados.find((a) => a.jogo_id === NOITE)!;
    expect(antes.status).toBe("ativo");
    expect((await c.renovar(antes.id)).status).toBe(201);
    expect((await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO })).status).toBe(201);

    negado(await c.pagar(), 409, INCLUSO);
    expect((await c.carrinho()).body.itens).toHaveLength(1);
    const depois = ((await c.biblioteca()).body as Library).alugados.find((a) => a.jogo_id === NOITE)!;
    expect(depois.vence_em).toBe(antes.vence_em);
  });

  it("jogo comprado que também está no plano: em Comprados e, com Premium, também em Do plano", async () => {
    const c = await entrar();
    await c.ir("2027-12-05T12:00:00");
    expect((await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO })).status).toBe(201);
    let lib = (await c.biblioteca()).body as Library;
    expect(lib.comprados.map((j) => j.jogo_id)).toContain(ARENA);
    expect(lib.do_plano.jogos.map((j) => j.jogo_id)).not.toContain(ARENA);
    expect((await c.jogar(ARENA)).status).toBe(200);

    expect((await c.mudar("premium")).status).toBe(200);
    lib = (await c.biblioteca()).body as Library;
    expect(lib.comprados.map((j) => j.jogo_id)).toContain(ARENA);
    expect(lib.do_plano).toMatchObject({ acesso: true });
    expect(lib.do_plano.jogos).toEqual(jogosDoPlano("premium"));
    expect(lib.do_plano.jogos).toHaveLength(20);
    expect((await c.jogar(CAVALEIROS)).status).toBe(200);
  });

  it("pendente: Jogar → 403 da pendência, do_plano sem acesso, e alugar é permitido", async () => {
    const c = await entrar();
    await c.ir("2027-12-05T12:00:00");
    const r = await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO_RECUSA_RENOVACAO });
    expect(r.status, r.text).toBe(201);
    await c.ir("2028-01-05T10:00:00");
    expect((await c.get()).body.status).toBe("pendente");

    negado(await c.jogar(RALLY), 403, PENDENTE);
    negado(await c.jogar(CAVALEIROS), 403, JOGO_DO_PREMIUM);
    const lib = (await c.biblioteca()).body as Library;
    expect(lib.do_plano.acesso).toBe(false);
    expect(lib.do_plano.jogos).toEqual(jogosDoPlano("basico"));
    expect((await c.detalhe("rally-das-dunas")).body.incluso_na_assinatura).toBe(false);
    expect((await c.alugar(RALLY)).status).toBe(201);
    const pago = await c.pagar();
    expect(pago.status, pago.text).toBe(201);
    expect((await c.jogar(RALLY)).status).toBe(200);
  });

  it("cancelada: abre até o fim do período; depois, pede para assinar e do_plano fica vazio", async () => {
    const c = await entrar();
    await c.ir("2027-12-05T12:00:00");
    expect((await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO })).status).toBe(201);
    expect((await c.cancelar()).body).toMatchObject({ status: "cancelada", acesso_ate: "2028-01-04" });
    expect((await c.jogar(RALLY)).status).toBe(200);
    negado(await c.alugar(RALLY), 409, INCLUSO);

    await c.ir("2028-01-04T23:59:59");
    expect((await c.jogar(RALLY)).status).toBe(200);
    expect((await c.biblioteca()).body.do_plano.acesso).toBe(true);

    await c.ir("2028-01-05T00:00:00");
    negado(await c.jogar(RALLY), 403, ASSINE_BASICO);
    expect((await c.biblioteca()).body.do_plano).toEqual({ acesso: false, jogos: [] });
    expect((await c.get()).body.status).toBe("encerrada");
  });

  it("aluguel expirado fora de planos continua 403 'Seu aluguel expirou.' com assinatura", async () => {
    const c = await entrar();
    await c.ir("2027-12-05T12:00:00");
    expect((await c.assinar({ plano: "premium", teste_gratis: false, cartao: CARTAO })).status).toBe(201);
    negado(await c.jogar(REINO), 403, "Seu aluguel expirou.");
  });

  it("aluguel expirado de jogo de plano: a mensagem do aluguel tem prioridade; com o plano, abre", async () => {
    const c = await entrar();
    await c.ir("2027-12-05T12:00:00");
    const noite = ((await c.biblioteca()).body as Library).alugados.find((a) => a.jogo_id === NOITE)!;
    expect(noite.vence_em).toBe(brt("2027-12-07T00:00:00").toISOString());
    await c.ir("2027-12-07T00:00:00");
    negado(await c.jogar(NOITE), 403, "Seu aluguel expirou.");
    expect((await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO })).status).toBe(201);
    expect((await c.jogar(NOITE)).status).toBe(200);
  });

  it("GET /api/games?plano=: Premium 20, Básico 10, plano inexistente → 422", async () => {
    const premium = await request(server).get("/api/games?plano=premium&tamanho=48");
    expect(premium.status).toBe(200);
    expect(premium.body.total).toBe(20);
    const ids = (premium.body.itens as { id: number }[]).map((g) => g.id);
    expect(ids.sort((a, b) => a - b)).toEqual(
      GAMES.filter((g) => g.planos.includes("premium"))
        .map((g) => g.id)
        .sort((a, b) => a - b),
    );
    const basico = await request(server).get("/api/games?plano=basico");
    expect(basico.status).toBe(200);
    expect(basico.body.total).toBe(10);
    const gold = await request(server).get("/api/games?plano=gold");
    expect(gold.status).toBe(422);
    expect(gold.body.errors).toEqual([{ campo: "plano", mensagem: "Plano inexistente." }]);
  });
});
