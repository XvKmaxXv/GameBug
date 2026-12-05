import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { type Order, addDays, brasiliaDay, brasiliaMidnight, orderSchema } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GAMES } from "../../src/catalog/data/games";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const idDe = (slug: string) => GAMES.findIndex((g) => g.slug === slug) + 1;
const jogo = (slug: string) => GAMES.find((g) => g.slug === slug)!;
const VALE = "vale-dos-ecos";
const PISTA = "pista-neon";
const NOITE = "noite-sem-lua"; // aluguel inicial ativo (7 dias, vence em 2 dias)
const REINO = "reino-de-quartzo"; // aluguel inicial expirado
const CPF = "529.982.247-25";
const DIA_MIN = 1440;

describe("checkout com aluguel (qa_user)", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;
  let token: string;
  let sessionId: string;
  let email: string;

  const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
  const cart = () => auth(request(server).get("/api/cart"));
  const agora = async () => new Date((await cart()).body.agora as string);
  const hoje = async () => brasiliaDay(await agora());
  const alugar = (slug: string, dias: number, inicio: string) =>
    auth(request(server).post("/api/cart/items")).send({
      jogo_id: idDe(slug),
      tipo: "aluguel",
      dias,
      inicio,
    });
  const comprar = (slug: string) =>
    auth(request(server).post("/api/cart/items")).send({ jogo_id: idDe(slug) });
  const avancar = (minutos: number) =>
    auth(request(server).post("/api/test/clock/advance")).send({ minutos });
  const alugados = async () =>
    (await auth(request(server).get("/api/library"))).body.alugados as {
      id: string;
      slug: string;
      status: string;
      comeca_em: string;
      vence_em: string;
      pedidos: { numero: string; tipo: string; dias: number }[];
    }[];
  const aluguel = async (slug: string) => (await alugados()).find((r) => r.slug === slug)!;
  const renovar = async (slug: string, dias: number) =>
    auth(request(server).post(`/api/rentals/${(await aluguel(slug)).id}/renew`)).send({ dias });
  const corpo = (pagamento: Record<string, unknown>, total_esperado: number) => ({
    comprador: { nome: "Ana Teste", cpf: CPF, email },
    pagamento,
    total_esperado,
  });
  const cartao = {
    tipo: "cartao",
    numero: "4111 1111 1111 1111",
    nome: "ANA TESTE",
    validade: "12/30",
    cvv: "123",
    parcelas: 1,
  };
  const pagar = async (pagamento: Record<string, unknown> = cartao, key = randomUUID()) =>
    auth(request(server).post("/api/checkout"))
      .set("Idempotency-Key", key)
      .send(corpo(pagamento, (await cart()).body.total as number));
  const confirmar = (id: string) => auth(request(server).post(`/api/orders/${id}/pix/confirm`));
  const inbox = async () =>
    (await request(server).get("/api/inbox").query({ to: email })).body as {
      assunto: string;
      corpo_texto: string;
    }[];

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => {
    await truncateAll(prisma);
    const qa = await login(server, "qa_user");
    token = qa.accessToken;
    sessionId = qa.sessionId;
    email = `qa+${randomUUID()}@exemplo.test`;
  });

  it("carrinho misto pago no cartão: pedido com os dois itens, aluguel ativo agora e e-mail", async () => {
    const d = await hoje();
    await comprar(VALE);
    await alugar(PISTA, 7, d);
    const r = await pagar();
    expect(r.status, r.text).toBe(201);
    expect(orderSchema.safeParse(r.body).success, r.text).toBe(true);
    const o = r.body as Order;
    expect(o.itens).toHaveLength(2);
    const al = o.itens.find((i) => i.tipo === "aluguel")!;
    expect(al).toMatchObject({ dias: 7, inicio: d, ultimo_dia: addDays(d, 6), renovacao: false });
    expect(o.itens.find((i) => i.tipo === "compra")).toMatchObject({
      dias: null,
      inicio: null,
      renovacao: null,
    });
    expect(o.total).toBe((jogo(VALE).precoCentavos + jogo(PISTA).aluguelCentavos.d7) / 100);

    const rental = await aluguel(PISTA);
    expect(rental.status).toBe("ativo");
    expect(Math.abs(Date.parse(rental.comeca_em) - Date.parse(o.criado_em))).toBeLessThan(1000);
    expect(rental.vence_em).toBe(brasiliaMidnight(addDays(d, 7)).toISOString());
    expect(rental.pedidos).toEqual([{ id: o.id, numero: o.numero, tipo: "aluguel", dias: 7 }]);
    const lib = (await auth(request(server).get("/api/library"))).body.comprados as { slug: string }[];
    expect(lib.map((l) => l.slug)).toContain(VALE);
    expect(lib.map((l) => l.slug)).not.toContain(PISTA);

    const [dia, mes, ano] = [d.slice(8), d.slice(5, 7), d.slice(0, 4)];
    const ult = addDays(d, 6);
    const mail = (await inbox()).find((e) => e.assunto === `Pedido ${o.numero} confirmado`)!;
    expect(mail.corpo_texto).toContain(
      `Aluguel — 7 dias, de ${dia}/${mes}/${ano} a ${ult.slice(8)}/${ult.slice(5, 7)}/${ult.slice(0, 4)}`,
    );
  });

  it("início futuro: o aluguel fica agendado e começa na meia-noite de Brasília", async () => {
    const inicio = addDays(await hoje(), 3);
    await alugar(PISTA, 3, inicio);
    expect((await pagar()).status).toBe(201);
    const r = await aluguel(PISTA);
    expect(r.status).toBe("agendado");
    expect(r.comeca_em).toBe(brasiliaMidnight(inicio).toISOString());
    expect(r.vence_em).toBe(brasiliaMidnight(addDays(inicio, 3)).toISOString());
  });

  it("Pix com aluguel: sem aluguel antes de confirmar; confirmar cria; e-mail de confirmação", async () => {
    await alugar(PISTA, 3, await hoje());
    const r = await pagar({ tipo: "pix" });
    expect(r.status, r.text).toBe(201);
    expect(r.body.status).toBe("aguardando_pagamento");
    expect(await aluguel(PISTA)).toBeUndefined();
    const c = await confirmar(r.body.id);
    expect(c.status, c.text).toBe(200);
    expect((await aluguel(PISTA)).status).toBe("ativo");
    const o = (await auth(request(server).get(`/api/orders/${r.body.id}`))).body as Order;
    expect(o.itens[0]).toMatchObject({ tipo: "aluguel", dias: 3 });
    expect((await inbox()).some((e) => e.assunto === `Pedido ${r.body.numero} confirmado`)).toBe(true);
  });

  it("Pix expirado não cria o aluguel", async () => {
    await alugar(PISTA, 3, await hoje());
    const r = await pagar({ tipo: "pix" });
    await avancar(31);
    const c = await confirmar(r.body.id);
    expect(c.status).toBe(409);
    expect(c.body.detail).toBe("Este Pix expirou.");
    expect(await aluguel(PISTA)).toBeUndefined();
  });

  it("renovação paga: vence_em do ativo inicial + 7 dias, e dois RentalOrder", async () => {
    const antes = await aluguel(NOITE);
    expect((await renovar(NOITE, 7)).status).toBe(201);
    const r = await pagar();
    expect(r.status, r.text).toBe(201);
    expect(r.body.itens[0]).toMatchObject({ tipo: "aluguel", dias: 7, inicio: null, renovacao: true });
    const depois = await aluguel(NOITE);
    expect(depois.vence_em).toBe(
      brasiliaMidnight(addDays(brasiliaDay(new Date(antes.vence_em)), 7)).toISOString(),
    );
    expect(depois.vence_em).toBe(brasiliaMidnight(addDays(await hoje(), 9)).toISOString());
    expect(depois.pedidos.map((p) => [p.numero, p.tipo, p.dias])).toEqual([
      ["GB-0003", "aluguel", 7],
      [r.body.numero, "renovacao", 7],
    ]);
    const mail = (await inbox()).find((e) => e.assunto === `Pedido ${r.body.numero} confirmado`)!;
    const ate = addDays(await hoje(), 9 - 1);
    expect(mail.corpo_texto).toContain(
      `Renovação — 7 dias, até ${ate.slice(8)}/${ate.slice(5, 7)}/${ate.slice(0, 4)}`,
    );
  });

  it("Foco 3: início hoje e o relógio passa da meia-noite → 409 com o carrinho; trocar o início conclui", async () => {
    const d = await hoje();
    await alugar(PISTA, 3, d);
    const total = (await cart()).body.total as number;
    const falta =
      Math.ceil((brasiliaMidnight(addDays(d, 1)).getTime() - (await agora()).getTime()) / 60_000) + 1;
    expect((await avancar(falta)).status).toBe(200);
    const r = await auth(request(server).post("/api/checkout"))
      .set("Idempotency-Key", randomUUID())
      .send(corpo(cartao, total));
    expect(r.status, r.text).toBe(409);
    expect(r.body.detail).toBe("A data de início de um aluguel já passou. Escolha outra.");
    expect(r.body.carrinho.itens[0]).toMatchObject({ jogo_id: idDe(PISTA), inicio: d });
    expect(await prisma.order.count({ where: { sessionId } })).toBe(3);
    const p = await auth(request(server).patch(`/api/cart/items/${idDe(PISTA)}`)).send({
      inicio: await hoje(),
    });
    expect(p.status, p.text).toBe(200);
    expect((await pagar()).status).toBe(201);
  });

  it("Pix que atravessa a meia-noite: o aluguel começa na confirmação e o vencimento segue o início", async () => {
    const d = await hoje();
    const falta = Math.ceil((brasiliaMidnight(addDays(d, 1)).getTime() - (await agora()).getTime()) / 60_000);
    // Chega a até 10 min da meia-noite, para o Pix (30 min) ainda valer depois de passá-la.
    const antes = Math.max(falta - 10, 0);
    if (antes > 0) await avancar(antes);
    await alugar(PISTA, 3, d);
    const r = await pagar({ tipo: "pix" });
    expect(r.status, r.text).toBe(201);
    await avancar(falta - antes + 1);
    expect(await hoje()).toBe(addDays(d, 1));
    const c = await confirmar(r.body.id);
    expect(c.status, c.text).toBe(200);
    const a = await aluguel(PISTA);
    expect(Math.abs(Date.parse(a.comeca_em) - (await agora()).getTime())).toBeLessThan(5000);
    expect(a.vence_em).toBe(brasiliaMidnight(addDays(d, 3)).toISOString());
    expect(a.status).toBe("ativo");
  });

  it("Foco 4: dois checkouts simultâneos com uma renovação → 1 pedido e vence_em estendido uma vez", async () => {
    const antes = await aluguel(NOITE);
    await renovar(NOITE, 7);
    const total = (await cart()).body.total as number;
    const [a, b] = await Promise.all(
      [randomUUID(), randomUUID()].map((k) =>
        auth(request(server).post("/api/checkout")).set("Idempotency-Key", k).send(corpo(cartao, total)),
      ),
    );
    expect([a!.status, b!.status].sort()).toEqual([201, 409]);
    const perdeu = a!.status === 409 ? a! : b!;
    expect(perdeu.body.detail).toBe("Seu carrinho está vazio.");
    expect(await prisma.order.count({ where: { sessionId } })).toBe(4);
    const depois = await aluguel(NOITE);
    expect(Date.parse(depois.vence_em) - Date.parse(antes.vence_em)).toBe(7 * DIA_MIN * 60_000);
    expect(depois.pedidos).toHaveLength(2);
  });

  it("renovação de aluguel que venceu → 409 no checkout", async () => {
    await renovar(NOITE, 7);
    await avancar(3 * DIA_MIN);
    const r = await pagar();
    expect(r.status, r.text).toBe(409);
    expect(r.body.detail).toBe("Este aluguel expirou. Alugue de novo.");
    expect(await prisma.order.count({ where: { sessionId } })).toBe(3);
  });

  it("renovação que expira antes de confirmar o Pix → 409 e o pedido segue aguardando", async () => {
    // Chega 10 min antes do vencimento do aluguel inicial.
    const noite = await aluguel(NOITE);
    const falta = Math.floor((Date.parse(noite.vence_em) - (await agora()).getTime()) / 60_000) - 10;
    await avancar(falta);
    expect((await renovar(NOITE, 3)).status).toBe(201);
    const r = await pagar({ tipo: "pix" });
    expect(r.status, r.text).toBe(201);
    await avancar(15);
    const c = await confirmar(r.body.id);
    expect(c.status, c.text).toBe(409);
    expect(c.body.detail).toBe("Este aluguel expirou. Alugue de novo.");
    const o = (await auth(request(server).get(`/api/orders/${r.body.id}`))).body as Order;
    expect(o.status).toBe("aguardando_pagamento");
    expect((await aluguel(NOITE)).pedidos).toHaveLength(1);
  });

  it("comprar o jogo do aluguel ativo inicial encerra o aluguel e o jogo entra nos comprados", async () => {
    await comprar(NOITE);
    const r = await pagar();
    expect(r.status, r.text).toBe(201);
    const a = await aluguel(NOITE);
    expect(a.status).toBe("encerrado");
    const lib = (await auth(request(server).get("/api/library"))).body.comprados as { slug: string }[];
    expect(lib.map((l) => l.slug)).toContain(NOITE);
    // o expirado segue expirado
    expect((await aluguel(REINO)).status).toBe("expirado");
  });
});
