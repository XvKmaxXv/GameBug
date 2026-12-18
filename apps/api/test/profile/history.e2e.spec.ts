import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { brasiliaDay, historyPageSchema, type HistoryItem, type Order } from "@gamebug/shared";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hashPassword } from "../../src/auth/passwords";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";
import { CARTAO, brt, relogio } from "../subscription/helpers";

const ESTRELA = 2; // estrela-de-ferro, R$ 100,00
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(50)]);
/** Jogos que não estão na biblioteca inicial (23 e 17). */
const LIVRES = Array.from({ length: 40 }, (_, i) => i + 1).filter((i) => i !== 23 && i !== 17);

describe("histórico da conta (qa_user)", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;
  let token: string;
  let sessionId: string;

  const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
  const hist = (q = "") => auth(request(server).get(`/api/profile/history${q}`));
  const wish = (id: number) => auth(request(server).post("/api/wishlist")).send({ jogo_id: id });
  const nums = (r: request.Response) => (r.body.itens as HistoryItem[]).map((i) => i.numero);
  const comprar = async (id: number) => {
    await auth(request(server).post("/api/cart/items")).send({ jogo_id: id });
    const total = (await auth(request(server).get("/api/cart"))).body.total;
    return auth(request(server).post("/api/checkout"))
      .set("Idempotency-Key", randomUUID())
      .send({
        comprador: { nome: "Ana Teste", cpf: "529.982.247-25", email: "ana@example.com" },
        pagamento: { tipo: "cartao", ...CARTAO, parcelas: 1 },
        total_esperado: total,
      });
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
    const l = await login(server, "qa_user");
    token = l.accessToken;
    sessionId = l.sessionId;
  });

  it("início: 3 pedidos, do mais novo ao mais antigo", async () => {
    const r = await hist();
    expect(r.status, r.text).toBe(200);
    expect(historyPageSchema.safeParse(r.body).success).toBe(true);
    expect(r.body).toMatchObject({ pagina: 1, por_pagina: 10, total: 3, total_paginas: 1 });
    expect(nums(r)).toEqual(["GB-0003", "GB-0002", "GB-0001"]);
    expect(r.body.itens[0]).toMatchObject({
      tipo: "pedido",
      numero: "GB-0003",
      descricao: "Reino de Quartzo, Noite sem Lua",
      valor: 31.8,
      status: "pago",
    });
  });

  it("ordenar por valor, com a compra de R$ 100", async () => {
    expect((await comprar(ESTRELA)).status).toBe(201);
    expect(nums(await hist("?ordem=valor&direcao=desc"))).toEqual([
      "GB-0004",
      "GB-0001",
      "GB-0002",
      "GB-0003",
    ]);
    expect(nums(await hist("?ordem=valor&direcao=asc"))).toEqual([
      "GB-0003",
      "GB-0002",
      "GB-0001",
      "GB-0004",
    ]);
  });

  it("8 adições: 11 linhas em 2 páginas; remover não apaga a linha", async () => {
    for (const id of LIVRES.slice(0, 8)) expect((await wish(id)).status).toBe(201);
    const p1 = await hist();
    expect(p1.body).toMatchObject({ total: 11, total_paginas: 2 });
    expect(p1.body.itens).toHaveLength(10);
    const adicao = p1.body.itens[0] as HistoryItem;
    expect(adicao).toMatchObject({ tipo: "lista_desejos", numero: null, valor: null, status: null });
    expect(adicao.descricao).toMatch(/^Adicionou .+/);
    expect(nums(await hist("?pagina=2"))).toEqual(["GB-0001"]);
    await auth(request(server).delete(`/api/wishlist/${LIVRES[0]}`)).expect(204);
    expect((await hist()).body.total).toBe(11);
  });

  it("assinatura Básico sem teste: linha AS-0001", async () => {
    const r = await auth(request(server).post("/api/subscription")).send({
      plano: "basico",
      teste_gratis: false,
      cartao: CARTAO,
    });
    expect(r.status, r.text).toBe(201);
    const h = await hist();
    expect(h.body.total).toBe(4);
    expect((h.body.itens as HistoryItem[]).find((i) => i.tipo === "assinatura")).toMatchObject({
      numero: "AS-0001",
      descricao: "Assinatura — plano Básico",
      valor: 29.9,
      status: "aprovada",
    });
  });

  it("pedidos de aluguel, misto e Pix expirado entram como pedido, com os nomes e o status do pedido", async () => {
    const [J1, J2, J3] = LIVRES.filter((i) => i !== ESTRELA);
    const item = (body: object) => auth(request(server).post("/api/cart/items")).send(body);
    const hoje = async () => brasiliaDay(new Date((await auth(request(server).get("/api/cart"))).body.agora));
    const pagar = async (pagamento: object) => {
      const total = (await auth(request(server).get("/api/cart"))).body.total;
      const r = await auth(request(server).post("/api/checkout"))
        .set("Idempotency-Key", randomUUID())
        .send({
          comprador: { nome: "Ana Teste", cpf: "529.982.247-25", email: "ana@example.com" },
          pagamento,
          total_esperado: total,
        });
      expect(r.status, r.text).toBe(201);
      return r.body as Order;
    };
    const cartao = { tipo: "cartao", ...CARTAO, parcelas: 1 };

    expect((await item({ jogo_id: J1, tipo: "aluguel", dias: 7, inicio: await hoje() })).status).toBe(201);
    const aluguel = await pagar(cartao);
    expect((await item({ jogo_id: ESTRELA })).status).toBe(201);
    expect((await item({ jogo_id: J2, tipo: "aluguel", dias: 3, inicio: await hoje() })).status).toBe(201);
    const misto = await pagar(cartao);
    expect(misto.itens.map((i) => i.tipo).sort()).toEqual(["aluguel", "compra"]);
    expect((await item({ jogo_id: J3 })).status).toBe(201);
    const pix = await pagar({ tipo: "pix" });
    expect((await auth(request(server).post("/api/test/clock/advance")).send({ minutos: 30 })).status).toBe(
      200,
    );

    const h = await hist();
    expect(h.body.total).toBe(6);
    const linhas = h.body.itens as HistoryItem[];
    for (const [o, status] of [
      [aluguel, "pago"],
      [misto, "pago"],
      [pix, "expirado"],
    ] as const) {
      expect(
        linhas.find((l) => l.numero === o.numero),
        o.numero,
      ).toMatchObject({
        tipo: "pedido",
        descricao: o.itens.map((i) => i.nome).join(", "),
        valor: o.total,
        status,
      });
    }
  });

  it("pagina além da última: 200 com itens vazios; parâmetros inválidos: 422", async () => {
    const r = await hist("?pagina=9");
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ itens: [], pagina: 9, total: 3 });
    for (const [q, campo, mensagem] of [
      ["?pagina=0", "pagina", "pagina precisa ser no mínimo 1"],
      ["?ordem=preco", "ordem", "Ordem inválida: use data ou valor."],
      ["?direcao=x", "direcao", "Direção inválida: use desc ou asc."],
    ]) {
      const e = await hist(q);
      expect(e.status, q).toBe(422);
      expect(e.body.detail).toBe("Os dados enviados são inválidos.");
      expect(e.body.errors).toContainEqual({ campo, mensagem });
    }
  });

  it("sem login: 401", async () => {
    expect((await request(server).get("/api/profile/history")).status).toBe(401);
  });

  it("conta do cadastro: total 0", async () => {
    await prisma.account.create({
      data: {
        email: "hist@exemplo.test",
        name: "Hist",
        passwordHash: await hashPassword("segredo123"),
        status: "ativa",
        activeBugs: [],
      },
    });
    const l = await login(server, "hist@exemplo.test", { senha: "segredo123" });
    const r = await request(server)
      .get("/api/profile/history")
      .set("Authorization", `Bearer ${l.accessToken}`);
    expect(r.status, r.text).toBe(200);
    expect(r.body).toMatchObject({ itens: [], total: 0, total_paginas: 0 });
  });

  it("Foco 2: 12 adições no mesmo instante; páginas estáveis nas 4 combinações", async () => {
    const em = relogio(prisma);
    await em(sessionId, brt("2027-12-05T12:00:00"));
    for (const id of LIVRES.slice(0, 12)) expect((await wish(id)).status).toBe(201);
    for (const ordem of ["data", "valor"]) {
      for (const direcao of ["desc", "asc"]) {
        const ler = async () => {
          const linhas: string[] = [];
          for (const pagina of [1, 2, 3]) {
            const r = await hist(`?ordem=${ordem}&direcao=${direcao}&pagina=${pagina}`);
            expect(r.status).toBe(200);
            for (const i of r.body.itens as HistoryItem[])
              linhas.push(`${i.numero ?? i.descricao}|${i.data}`);
          }
          return linhas;
        };
        const a = await ler();
        const b = await ler();
        expect(a, `${ordem} ${direcao}`).toHaveLength(15);
        expect(new Set(a).size).toBe(15);
        expect(b).toEqual(a);
      }
    }
  });

  it("Foco 5: o reset com tudo mexido", async () => {
    await auth(request(server).patch("/api/profile")).send({
      nome_exibicao: "Ana QA",
      bio: "Testo tudo.",
      preferencias: { esconder_18: true },
    });
    expect(
      (await auth(request(server).post("/api/profile/avatar")).attach("arquivo", PNG, "a.png")).status,
    ).toBe(200);
    for (const id of LIVRES.slice(0, 3)) await wish(id);
    expect((await hist()).body.total).toBe(6);
    expect((await auth(request(server).post("/api/test/reset"))).status).toBe(200);

    const perfil = await auth(request(server).get("/api/profile"));
    expect(perfil.body).toMatchObject({
      nome_exibicao: "qa_user",
      bio: "",
      tem_avatar: false,
      preferencias: { ofertas_email: false, avisos: true, esconder_18: false, perfil_publico: false },
    });
    expect((await auth(request(server).get("/api/profile/avatar"))).status).toBe(404);
    expect((await auth(request(server).get("/api/games?tamanho=48"))).body.total).toBe(40);
    expect((await auth(request(server).get("/api/wishlist"))).body).toEqual([]);
    const h = await hist();
    expect(h.body.total).toBe(3);
    expect(nums(h)).toEqual(["GB-0003", "GB-0002", "GB-0001"]);
    const me = await auth(request(server).get("/api/auth/me"));
    expect(me.body.usuario).toMatchObject({ nome_exibicao: "qa_user", tem_avatar: false });
  });
});
