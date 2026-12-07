import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { type WishlistItem } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const ESTRELA = 2; // estrela-de-ferro, R$ 100,00
const VALE = 3; // vale-dos-ecos, R$ 79,90
const LABIRINTO = 8; // labirinto-de-vidro, R$ 29,90
const CPF = "529.982.247-25";

describe("compra paga tira da lista de desejos (qa_user)", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;
  let token: string;

  const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
  const wish = (id: number) => auth(request(server).post("/api/wishlist")).send({ jogo_id: id });
  const lista = async () =>
    ((await auth(request(server).get("/api/wishlist"))).body as WishlistItem[]).map((i) => i.jogo_id);
  const cart = () => auth(request(server).get("/api/cart"));
  const comprar = (id: number) => auth(request(server).post("/api/cart/items")).send({ jogo_id: id });
  const alugar = async (id: number) => {
    const agora = new Date((await cart()).body.agora as string);
    const inicio = new Date(agora.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
    return auth(request(server).post("/api/cart/items")).send({
      jogo_id: id,
      tipo: "aluguel",
      dias: 3,
      inicio,
    });
  };
  const pagar = async (pagamento: Record<string, unknown>) =>
    auth(request(server).post("/api/checkout"))
      .set("Idempotency-Key", randomUUID())
      .send({
        comprador: { nome: "Ana Teste", cpf: CPF, email: "ana@example.com" },
        pagamento,
        total_esperado: (await cart()).body.total,
      });
  const cartao = (numero = "4111 1111 1111 1111") => ({
    tipo: "cartao",
    numero,
    nome: "ANA TESTE",
    validade: "12/30",
    cvv: "123",
    parcelas: 1,
  });

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => {
    await truncateAll(prisma);
    token = (await login(server, "qa_user")).accessToken;
  });

  it("cartão aprovado tira o jogo comprado da lista", async () => {
    await wish(ESTRELA);
    await wish(VALE);
    await comprar(ESTRELA);
    expect((await pagar(cartao())).status).toBe(201);
    expect(await lista()).toEqual([VALE]);
  });

  it("cartão recusado e Pix aguardando mantêm; o Pix confirmado tira", async () => {
    await wish(ESTRELA);
    await comprar(ESTRELA);
    expect((await pagar(cartao("4000 0000 0000 0002"))).status).toBe(402);
    expect(await lista()).toEqual([ESTRELA]);

    const pix = await pagar({ tipo: "pix" });
    expect(pix.status, pix.text).toBe(201);
    expect(await lista()).toEqual([ESTRELA]);

    const ok = await auth(request(server).post(`/api/orders/${pix.body.id}/pix/confirm`));
    expect(ok.status, ok.text).toBe(200);
    expect(await lista()).toEqual([]);
  });

  it("aluguel pago não tira da lista", async () => {
    await wish(LABIRINTO);
    const a = await alugar(LABIRINTO);
    expect(a.status, a.text).toBe(201);
    expect((await pagar(cartao())).status).toBe(201);
    expect(await lista()).toEqual([LABIRINTO]);
  });

  it("pedido misto: só o comprado sai", async () => {
    await wish(ESTRELA);
    await wish(LABIRINTO);
    await comprar(ESTRELA);
    expect((await alugar(LABIRINTO)).status).toBe(201);
    expect((await pagar(cartao())).status).toBe(201);
    expect(await lista()).toEqual([LABIRINTO]);
  });
});
