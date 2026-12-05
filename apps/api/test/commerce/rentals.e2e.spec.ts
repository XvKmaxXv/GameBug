import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { type Rental, addDays, brasiliaDay, formatDayBr, rentalSchema } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GAMES } from "../../src/catalog/data/games";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const idDe = (slug: string) => GAMES.findIndex((g) => g.slug === slug) + 1;
const NOITE = idDe("noite-sem-lua"); // aluguel inicial ativo
const REINO = idDe("reino-de-quartzo"); // aluguel inicial expirado
const TORRES = idDe("torres-de-cristal"); // comprado

describe("aluguéis, Jogar e detalhe (qa_user)", () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication["getHttpServer"]>;
  let prisma: PrismaService;
  let token: string;

  const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
  const lista = () => auth(request(server).get("/api/rentals"));
  const jogar = (id: number) => auth(request(server).post(`/api/library/${id}/play`));
  const avancar = (minutos: number) =>
    auth(request(server).post("/api/test/clock/advance")).send({ minutos });
  const agora = async () => new Date((await auth(request(server).get("/api/cart"))).body.agora as string);
  const alugar = async (jogo_id: number, dias: number) =>
    auth(request(server).post("/api/cart/items")).send({
      jogo_id,
      tipo: "aluguel",
      dias,
      inicio: brasiliaDay(await agora()),
    });

  const pagar = (total: number) =>
    auth(request(server).post("/api/checkout"))
      .set("Idempotency-Key", randomUUID())
      .send({
        comprador: { nome: "Ana Teste", cpf: "529.982.247-25", email: "ana@example.com" },
        pagamento: {
          tipo: "cartao",
          numero: "4111 1111 1111 1111",
          nome: "ANA TESTE",
          validade: "12/30",
          cvv: "123",
          parcelas: 1,
        },
        total_esperado: total,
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

  it("GET /api/rentals como primeira chamada da sessão: 2 iniciais, ativo antes do expirado", async () => {
    const r = await lista();
    expect(r.status, r.text).toBe(200);
    const itens = r.body as Rental[];
    for (const i of itens) expect(rentalSchema.safeParse(i).success).toBe(true);
    expect(itens.map((i) => [i.slug, i.status, i.dias_restantes])).toEqual([
      ["noite-sem-lua", "ativo", 2],
      ["reino-de-quartzo", "expirado", 0],
    ]);
  });

  it("GET /api/rentals/{id}: detalhe; 404 para id desconhecido e para não uuid", async () => {
    const [primeiro] = (await lista()).body as Rental[];
    const ok = await auth(request(server).get(`/api/rentals/${primeiro!.id}`));
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual(primeiro);
    for (const id of ["0b7e5c52-6f0e-4c1d-9a55-3d1f2f7a9c10", "abc"]) {
      const r = await auth(request(server).get(`/api/rentals/${id}`));
      expect(r.status).toBe(404);
      expect(r.body.detail).toBe("Aluguel não encontrado.");
    }
  });

  it("exige login", async () => {
    expect((await request(server).get("/api/rentals")).status).toBe(401);
    expect((await request(server).post(`/api/library/${NOITE}/play`)).status).toBe(401);
  });

  it("Jogar: 1 s antes do vencimento 200; no vencimento 403 'Seu aluguel expirou.'", async () => {
    const [ativo] = (await lista()).body as Rental[];
    const falta = Date.parse(ativo!.vence_em) - (await agora()).getTime();
    await avancar(Math.floor((falta - 1000) / 60000));
    const antes = (await lista()).body as Rental[];
    // até o último minuto cheio antes de 1 s do fim, o aluguel ainda está ativo
    expect(antes[0]).toMatchObject({ slug: "noite-sem-lua", status: "ativo" });
    expect((await jogar(NOITE)).status).toBe(200);
    const restante = Date.parse(ativo!.vence_em) - (await agora()).getTime();
    await avancar(Math.ceil(restante / 60000));
    expect(((await lista()).body as Rental[]).find((r) => r.slug === "noite-sem-lua")!.status).toBe(
      "expirado",
    );
    const r = await jogar(NOITE);
    expect(r.status).toBe(403);
    expect(r.body.detail).toBe("Seu aluguel expirou.");
  });

  it("Jogar: agendado 403 com a data; às 00:00 do início 200", async () => {
    const hoje = brasiliaDay(await agora());
    const inicio = addDays(hoje, 3);
    const add = await auth(request(server).post("/api/cart/items")).send({
      jogo_id: idDe("vale-dos-ecos"),
      tipo: "aluguel",
      dias: 3,
      inicio,
    });
    expect(add.status, add.text).toBe(201);
    const pago = await pagar(add.body.total as number);
    expect(pago.status, pago.text).toBe(201);
    const vale = idDe("vale-dos-ecos");
    const ag = ((await lista()).body as Rental[]).find((r) => r.jogo_id === vale)!;
    expect(ag.status).toBe("agendado");
    expect(ag.dias_restantes).toBe(0);
    const r = await jogar(vale);
    expect(r.status).toBe(403);
    expect(r.body.detail).toBe(`Seu aluguel começa em ${formatDayBr(inicio)}.`);
    const falta = Date.parse(ag.comeca_em) - (await agora()).getTime();
    await avancar(Math.ceil(falta / 60000) - 1);
    expect((await jogar(vale)).status).toBe(403);
    await avancar(1);
    expect((await jogar(vale)).status, "às 00:00 do início").toBe(200);
  });

  it("Jogar: comprado 200; sem nada 404", async () => {
    const ok = await jogar(TORRES);
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ jogo: "Torres de Cristal" });
    const nada = await jogar(idDe("vale-dos-ecos"));
    expect(nada.status).toBe(404);
    expect(nada.body.detail).toBe("Este jogo não está na sua biblioteca.");
  });

  it("Jogar: expirado inicial 403", async () => {
    const r = await jogar(REINO);
    expect(r.status).toBe(403);
    expect(r.body.detail).toBe("Seu aluguel expirou.");
  });

  it("alugar de novo um expirado cria outro aluguel e aluguel_atual aponta o novo", async () => {
    const add = await alugar(REINO, 3);
    expect(add.status, add.text).toBe(201);
    const pago = await pagar(add.body.total as number);
    expect(pago.status, pago.text).toBe(201);
    const itens = ((await lista()).body as Rental[]).filter((r) => r.jogo_id === REINO);
    expect(itens.map((r) => r.status).sort()).toEqual(["ativo", "expirado"]);
    const novo = itens.find((r) => r.status === "ativo")!;
    const det = await auth(request(server).get("/api/games/reino-de-quartzo"));
    expect(det.body.aluguel_atual).toEqual({ id: novo.id, status: "ativo", vence_em: novo.vence_em });
  });

  it("outra sessão não vê o aluguel (404)", async () => {
    const [meu] = (await lista()).body as Rental[];
    const outro = (await login(server, "qa_user")).accessToken;
    const r = await request(server).get(`/api/rentals/${meu!.id}`).set("Authorization", `Bearer ${outro}`);
    expect(r.status).toBe(404);
  });

  it("detalhe do jogo: aluguel_atual no ativo, null no expirado e sem login", async () => {
    const [ativo] = (await lista()).body as Rental[];
    const a = await auth(request(server).get("/api/games/noite-sem-lua"));
    expect(a.body.aluguel_atual).toEqual({ id: ativo!.id, status: "ativo", vence_em: ativo!.vence_em });
    const e = await auth(request(server).get("/api/games/reino-de-quartzo"));
    expect(e.body.aluguel_atual).toBeNull();
    const s = await request(server).get("/api/games/noite-sem-lua");
    expect(s.body.aluguel_atual).toBeNull();
  });
});
