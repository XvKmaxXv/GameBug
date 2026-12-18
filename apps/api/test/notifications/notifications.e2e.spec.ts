import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { MSG_NOTIFICACAO_NAO_ENCONTRADA, brasiliaDay, formatDayBr } from "@gamebug/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login, type LoggedIn } from "../helpers/login";
import { CARTAO } from "../subscription/helpers";

type Server = Parameters<typeof request>[0];
interface Notif {
  id: string;
  tipo: string;
  titulo: string;
  mensagem: string;
  link: string | null;
  criada_em: string;
  lida: boolean;
}
interface Lista {
  itens: Notif[];
  nao_lidas: number;
}

const VALE = 3; // vale-dos-ecos
const PISTA = 11; // pista-neon, promoção de 5 dias

function cliente(server: Server, token: string) {
  const auth = (r: request.Test) => r.set("Authorization", `Bearer ${token}`);
  const lista = async (): Promise<Lista> => {
    const r = await auth(request(server).get("/api/notifications"));
    expect(r.status, r.text).toBe(200);
    return r.body as Lista;
  };
  return {
    lista,
    tipos: async () => (await lista()).itens.map((n) => n.tipo),
    avancar: async (body: { dias?: number; horas?: number }) => {
      const r = await auth(request(server).post("/api/test/clock/advance")).send(body);
      expect(r.status, r.text).toBe(200);
    },
    ler: (id: string) => auth(request(server).post(`/api/notifications/${id}/read`)),
    lerTodas: () => auth(request(server).post("/api/notifications/read-all")),
    perfil: (preferencias: object) => auth(request(server).patch("/api/profile")).send({ preferencias }),
    assinar: (body: object) => auth(request(server).post("/api/subscription")).send(body),
    reset: () => auth(request(server).post("/api/test/reset")),
    lista_desejos: (jogo_id: number) => auth(request(server).post("/api/wishlist")).send({ jogo_id }),
    rentals: async () => (await auth(request(server).get("/api/rentals"))).body as Record<string, string>[],
    /** Põe o jogo no carrinho (comprar ou alugar por `dias` a partir de hoje) e paga com cartão aprovado. */
    comprar: async (jogo_id: number, aluguelDias?: number) => {
      const agora = (await auth(request(server).get("/api/cart"))).body.agora as string;
      const item = aluguelDias
        ? { jogo_id, tipo: "aluguel", dias: aluguelDias, inicio: brasiliaDay(new Date(agora)) }
        : { jogo_id };
      expect((await auth(request(server).post("/api/cart/items")).send(item)).status).toBe(201);
      const total = (await auth(request(server).get("/api/cart"))).body.total as number;
      const r = await auth(request(server).post("/api/checkout"))
        .set("Idempotency-Key", randomUUID())
        .send({
          comprador: { nome: "Ana Teste", cpf: "529.982.247-25", email: "ana@exemplo.test" },
          pagamento: { tipo: "cartao", ...CARTAO, parcelas: 1 },
          total_esperado: total,
        });
      expect(r.status, r.text).toBe(201);
      return r.body as { id: string; numero: string };
    },
  };
}

describe("notificações", () => {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());

  let s: LoggedIn;
  let c: ReturnType<typeof cliente>;
  beforeEach(async () => {
    await truncateAll(prisma);
    s = await login(server, "qa_user");
    c = cliente(server, s.accessToken);
  });

  it("sem login → 401 nas três rotas", async () => {
    expect((await request(server).get("/api/notifications")).status).toBe(401);
    expect((await request(server).post("/api/notifications/read-all")).status).toBe(401);
    expect((await request(server).post(`/api/notifications/${randomUUID()}/read`)).status).toBe(401);
  });

  it("estado inicial: sem notificações, e os pedidos iniciais e o aluguel já vencido não geram aviso", async () => {
    expect(await c.lista()).toEqual({ itens: [], nao_lidas: 0 });
    // A segunda leitura (estado da compra já criado) continua vazia.
    expect(await c.lista()).toEqual({ itens: [], nao_lidas: 0 });
  });

  it("relógio já avançado antes da primeira leitura: os pedidos e aluguéis iniciais continuam sem aviso", async () => {
    await c.avancar({ dias: 10 });
    expect(await c.lista()).toEqual({ itens: [], nao_lidas: 0 });
  });

  it("reset com o relógio já avançado: o estado inicial refeito não gera aviso", async () => {
    await c.lista();
    await c.avancar({ dias: 10 });
    expect((await c.reset()).status).toBeLessThan(300);
    expect(await c.lista()).toEqual({ itens: [], nao_lidas: 0 });
  });

  describe("estado inicial criado com o relógio avançado, e o relógio voltado depois", () => {
    const voltarRelogio = async () => {
      const r = await request(server)
        .post("/api/test/clock/reset")
        .set("Authorization", `Bearer ${s.accessToken}`);
      expect(r.status, r.text).toBeLessThan(300);
    };
    beforeEach(async () => {
      await c.avancar({ dias: 10 });
      expect(await c.lista()).toEqual({ itens: [], nao_lidas: 0 });
      await voltarRelogio();
    });

    it("pedido pago depois gera pedido_confirmado", async () => {
      const pedido = await c.comprar(VALE);
      const l = await c.lista();
      expect(l.itens.map((n) => n.tipo)).toEqual(["pedido_confirmado"]);
      expect(l.itens[0]!.titulo).toBe(`Pedido ${pedido.numero} confirmado`);
    });

    it("aluguel feito depois gera aluguel_vencendo", async () => {
      await c.comprar(VALE, 7);
      const nome = (await c.rentals()).find((r) => Number(r.jogo_id) === VALE)!.nome!;
      await c.avancar({ dias: 6 });
      const dia6 = (await c.lista()).itens.filter((n) => n.mensagem.includes(nome));
      expect(dia6.map((n) => n.tipo)).toEqual(["aluguel_vencendo"]);
    });
  });

  it("pagar com cartão aprovado gera pedido_confirmado com o link do pedido", async () => {
    const pedido = await c.comprar(VALE);
    const l = await c.lista();
    expect(l.nao_lidas).toBe(1);
    expect(l.itens[0]).toMatchObject({
      tipo: "pedido_confirmado",
      titulo: `Pedido ${pedido.numero} confirmado`,
      mensagem: "Seu pagamento foi aprovado.",
      link: `/pedidos/${pedido.id}`,
      lida: false,
    });
    expect(await c.tipos()).toEqual(["pedido_confirmado"]);
  });

  it("aluguel inicial de 7 dias: avançar para dentro das 24 h gera aluguel_vencendo com a data e a hora certas", async () => {
    await c.lista();
    expect(await c.tipos()).toEqual([]);
    await c.avancar({ dias: 1 });
    const l = await c.lista();
    expect(l.itens.map((n) => n.tipo)).toEqual(["aluguel_vencendo"]);
    const vence = new Date((await c.rentals()).find((r) => r.nome === "Noite sem Lua")!.vence_em!);
    expect(l.itens[0]).toMatchObject({
      titulo: "Seu aluguel vence amanhã",
      mensagem: `O aluguel de Noite sem Lua vence em ${formatDayBr(brasiliaDay(vence))} às 00:00.`,
      link: "/biblioteca?aba=alugados",
    });
    // Sair uma vez só: ler de novo não repete.
    expect(await c.tipos()).toEqual(["aluguel_vencendo"]);
  });

  it("Foco 3: avançar 30 dias com o aluguel de 7 dias ativo gera só o aluguel_vencido", async () => {
    await c.lista();
    await c.avancar({ dias: 30 });
    const l = await c.lista();
    expect(l.itens.map((n) => n.tipo)).toEqual(["aluguel_vencido"]);
    expect(l.itens[0]).toMatchObject({
      titulo: "Seu aluguel terminou",
      mensagem: "O aluguel de Noite sem Lua terminou. Renove para continuar jogando.",
    });
  });

  it("Foco 3: avançar 6 dias e depois mais 2 gera os dois avisos, um de cada", async () => {
    await c.comprar(VALE, 7);
    const nome = (await c.rentals()).find((r) => Number(r.jogo_id) === VALE)!.nome!;
    await c.avancar({ dias: 6 });
    const dia6 = (await c.lista()).itens.filter((n) => n.mensagem.includes(nome));
    expect(dia6.map((n) => n.tipo)).toEqual(["aluguel_vencendo"]);
    await c.avancar({ dias: 2 });
    const dia8 = (await c.lista()).itens.filter((n) => n.mensagem.includes(nome));
    expect(dia8.map((n) => n.tipo).sort()).toEqual(["aluguel_vencendo", "aluguel_vencido"]);
  });

  it("Foco 3: sincronizar em paralelo não duplica nenhum aviso", async () => {
    await c.lista();
    await c.avancar({ dias: 1 });
    const respostas = await Promise.all(Array.from({ length: 6 }, () => c.lista()));
    for (const r of respostas) expect(r.itens).toHaveLength(1);
    const chaves = await prisma.sessionNotification.findMany({ where: { sessionId: s.sessionId } });
    expect(chaves.map((n) => n.seq)).toEqual([1]);
    expect((await prisma.testSession.findUniqueOrThrow({ where: { id: s.sessionId } })).notificationSeq).toBe(
      1,
    );
  });

  it("promoção da lista de desejos: avisa dentro das 24 h do fim, e depois do fim não avisa", async () => {
    expect((await c.lista_desejos(PISTA)).status).toBe(201);
    await c.avancar({ dias: 3 });
    expect(await c.tipos()).not.toContain("promocao_terminando");
    await c.avancar({ dias: 1, horas: 1 });
    const l = await c.lista();
    expect(l.itens.filter((n) => n.tipo === "promocao_terminando")).toHaveLength(1);
    expect(l.itens.find((n) => n.tipo === "promocao_terminando")).toMatchObject({
      tipo: "promocao_terminando",
      link: "/jogos/pista-neon",
    });
    expect(l.itens.find((n) => n.tipo === "promocao_terminando")!.mensagem).toMatch(
      /^Pista Neon, da sua lista de desejos, está por R\$ 39,90 até \d\d\/\d\d\/\d{4}\.$/,
    );
  });

  it("promoção que já acabou antes da primeira leitura não gera aviso", async () => {
    expect((await c.lista_desejos(PISTA)).status).toBe(201);
    await c.avancar({ dias: 10 });
    expect(await c.tipos()).not.toContain("promocao_terminando");
  });

  it("marcar como lida, marcar todas, outra sessão e id inválido", async () => {
    await c.comprar(VALE);
    await c.avancar({ dias: 1 });
    const antes = await c.lista();
    expect(antes.nao_lidas).toBe(2);
    const [primeira, segunda] = antes.itens;

    expect((await c.ler(primeira!.id)).status).toBe(204);
    const meio = await c.lista();
    expect(meio.nao_lidas).toBe(1);
    expect(meio.itens.find((n) => n.id === primeira!.id)!.lida).toBe(true);
    expect((await c.ler(primeira!.id)).status).toBe(204);

    const outra = cliente(server, (await login(server, "qa_user")).accessToken);
    const r404 = await outra.ler(segunda!.id);
    expect(r404.status).toBe(404);
    expect(r404.body).toMatchObject({ status: 404, detail: MSG_NOTIFICACAO_NAO_ENCONTRADA });
    expect((await c.ler("abc")).status).toBe(404);
    expect((await c.ler(randomUUID())).status).toBe(404);
    expect((await c.lista()).nao_lidas).toBe(1);

    expect((await c.lerTodas()).status).toBe(204);
    const fim = await c.lista();
    expect(fim.nao_lidas).toBe(0);
    expect(fim.itens.every((n) => n.lida)).toBe(true);
  });

  it("ordem: da mais nova para a mais antiga, e o contador conta todas as não lidas, não só as 50", async () => {
    const sid = s.sessionId;
    await c.lista();
    await prisma.sessionNotification.createMany({
      data: Array.from({ length: 55 }, (_, i) => ({
        sessionId: sid,
        seq: i + 1,
        chave: `teste:${i}`,
        tipo: "pedido_confirmado",
        titulo: `Pedido ${i}`,
        mensagem: "Seu pagamento foi aprovado.",
        link: null,
        criadaEm: new Date("2026-12-12T12:00:00Z"),
      })),
    });
    const l = await c.lista();
    expect(l.itens).toHaveLength(50);
    expect(l.nao_lidas).toBe(55);
    expect(l.itens[0]!.titulo).toBe("Pedido 54");
    expect(l.itens[49]!.titulo).toBe("Pedido 5");
  });

  it("preferência Avisos desligada: o aluguel não gera aviso, mas o pedido sim", async () => {
    expect((await c.perfil({ avisos: false })).status).toBe(200);
    await c.comprar(VALE);
    await c.avancar({ dias: 1 });
    expect(await c.tipos()).toEqual(["pedido_confirmado"]);
    await c.avancar({ dias: 30 });
    expect(await c.tipos()).toEqual(["pedido_confirmado"]);
  });

  describe("Manutenção concluída", () => {
    const seg = (s: number) => new Date(Date.now() + s * 1000);
    const incidente = (data: {
      tipo: string;
      origem: "comando" | "surpresa";
      avisoEm?: Date;
      inicio: Date;
      fim: Date;
    }) => prisma.sessionIncident.create({ data: { sessionId: s.sessionId, ...data } });

    it("o aviso diz os segundos configurados, mesmo lido um pouco depois de começar", async () => {
      await incidente({
        tipo: "manutencao",
        origem: "comando",
        avisoEm: seg(-1.5),
        inicio: seg(13.5),
        fim: seg(43.5),
      });
      const [aviso] = (await c.lista()).itens;
      expect(aviso?.tipo).toBe("manutencao_programada");
      expect(aviso?.mensagem).toBe("O site entra em manutenção em 15 segundos.");
    });

    it("a manutenção que já acabou gera uma vez só e não volta depois do reset", async () => {
      await incidente({
        tipo: "manutencao",
        origem: "comando",
        avisoEm: seg(-60),
        inicio: seg(-30),
        fim: seg(-10),
      });
      expect(await c.tipos()).toEqual(["manutencao_concluida"]);
      expect((await c.reset()).status).toBeLessThan(300);
      expect(await c.lista()).toEqual({ itens: [], nao_lidas: 0 });
      expect(await c.lista()).toEqual({ itens: [], nao_lidas: 0 });
    });

    it("a manutenção encerrada ainda no aviso não gera", async () => {
      const agora = seg(0);
      await incidente({
        tipo: "manutencao",
        origem: "comando",
        avisoEm: seg(-20),
        inicio: seg(10),
        fim: seg(40),
      }).then((m) =>
        // Forma que o DELETE /api/test/incident grava: início e fim no encerramento.
        prisma.sessionIncident.update({
          where: { id: m.id },
          data: { encerradoEm: agora, inicio: agora, fim: agora },
        }),
      );
      expect(await c.tipos()).not.toContain("manutencao_concluida");
    });

    it("manutenção por comando encerrada no aviso pelo DELETE: não gera", async () => {
      const auth = { Authorization: `Bearer ${s.accessToken}` };
      const r = await request(server)
        .post("/api/test/incident")
        .set(auth)
        .send({ tipo: "manutencao", aviso_segundos: 60 });
      expect(r.status, r.text).toBe(201);
      expect(r.body.status).toBe("avisado");
      expect(await c.tipos()).toEqual(["manutencao_programada"]);
      expect((await request(server).delete("/api/test/incident").set(auth)).status).toBe(204);
      expect(await c.tipos()).not.toContain("manutencao_concluida");
    });

    it("surpresa que chegou com um comando em andamento, lida depois do início: não gera", async () => {
      await incidente({ tipo: "pagamento_fora", origem: "comando", inicio: seg(-60), fim: seg(60) });
      await incidente({
        tipo: "manutencao",
        origem: "surpresa",
        avisoEm: seg(-30),
        inicio: seg(-15),
        fim: seg(10),
      });
      expect(await c.tipos()).toEqual([]);
      expect(await c.tipos()).toEqual([]);
    });

    it("surpresa que chegou com um comando em andamento, sem leitura até o fim dela: não gera", async () => {
      await incidente({ tipo: "pagamento_fora", origem: "comando", inicio: seg(-90), fim: seg(60) });
      await incidente({
        tipo: "manutencao",
        origem: "surpresa",
        avisoEm: seg(-60),
        inicio: seg(-45),
        fim: seg(-20),
      });
      expect(await c.tipos()).toEqual([]);
    });
  });

  it("reset apaga as notificações, mantém a sequência e permite que os avisos voltem", async () => {
    await c.lista();
    await c.avancar({ dias: 1 });
    expect(await c.tipos()).toEqual(["aluguel_vencendo"]);
    expect((await c.reset()).status).toBeLessThan(300);
    expect(await prisma.sessionNotification.count({ where: { sessionId: s.sessionId } })).toBe(0);
    // A sequência não volta: o canal em tempo real (Last-Event-ID) conta com ela sempre crescente.
    expect((await prisma.testSession.findUniqueOrThrow({ where: { id: s.sessionId } })).notificationSeq).toBe(
      1,
    );
    expect(await c.tipos()).toEqual([]);
    await c.avancar({ dias: 1 });
    expect(await c.tipos()).toEqual(["aluguel_vencendo"]);
    expect(
      (await prisma.sessionNotification.findFirstOrThrow({ where: { sessionId: s.sessionId } })).seq,
    ).toBe(2);
  });
});

describe("notificações por e-mail (conta do cadastro)", () => {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(prisma));

  const EMAIL = "ana@exemplo.test";
  const caixa = async () =>
    (await request(server).get("/api/inbox").query({ to: EMAIL })).body as {
      assunto: string;
      corpo_texto: string;
      links: string[];
    }[];

  async function entrar() {
    expect(
      (
        await request(server)
          .post("/api/auth/register")
          .send({ nome: "Ana Teste", email: EMAIL, senha: "segredo123" })
      ).status,
    ).toBe(201);
    const codigo = (
      (await request(server).get("/api/inbox").query({ to: EMAIL })).body as { codigo: string }[]
    )[0]!.codigo;
    expect((await request(server).post("/api/auth/confirm").send({ email: EMAIL, codigo })).status).toBe(200);
    const l = await login(server, EMAIL, { senha: "segredo123" });
    return cliente(server, l.accessToken);
  }

  it("aluguel perto do vencimento: e-mail 'Seu aluguel de <jogo> vence amanhã' com o link da biblioteca", async () => {
    const c = await entrar();
    await c.comprar(VALE, 7);
    const nome = (await c.rentals())[0]!.nome!;
    await c.avancar({ dias: 6 });
    expect((await c.tipos()).filter((t) => t === "aluguel_vencendo")).toHaveLength(1);
    const email = (await caixa()).find((m) => m.assunto === `Seu aluguel de ${nome} vence amanhã`);
    expect(email).toBeDefined();
    expect(email!.corpo_texto).toContain("às 00:00");
    expect(email!.links[0]).toMatch(/\/biblioteca\?aba=alugados$/);
    // Lido de novo, o e-mail não se repete.
    await c.lista();
    expect((await caixa()).filter((m) => m.assunto.startsWith("Seu aluguel de"))).toHaveLength(1);
  });

  it("Avisos desligada: sem e-mail de aluguel", async () => {
    const c = await entrar();
    await c.perfil({ avisos: false });
    await c.comprar(VALE, 7);
    await c.avancar({ dias: 6 });
    await c.lista();
    expect((await caixa()).filter((m) => m.assunto.startsWith("Seu aluguel de"))).toHaveLength(0);
  });

  it("Ofertas ligada e jogo em promoção na lista: e-mail da promoção; desligada: sem e-mail", async () => {
    const c = await entrar();
    await c.perfil({ ofertas_email: true });
    expect((await c.lista_desejos(PISTA)).status).toBe(201);
    await c.avancar({ dias: 4, horas: 1 });
    expect(await c.tipos()).toContain("promocao_terminando");
    const email = (await caixa()).find((m) => m.assunto === "Pista Neon em promoção até amanhã");
    expect(email).toBeDefined();
    expect(email!.corpo_texto).toContain("R$ 39,90");
    expect(email!.corpo_texto).toContain("R$ 59,90");
    expect(email!.links[0]).toMatch(/\/jogos\/pista-neon$/);
  });

  it("Ofertas desligada: a promoção gera a notificação, mas não o e-mail", async () => {
    const c = await entrar();
    expect((await c.lista_desejos(PISTA)).status).toBe(201);
    await c.avancar({ dias: 4, horas: 1 });
    expect(await c.tipos()).toContain("promocao_terminando");
    expect((await caixa()).filter((m) => m.assunto.includes("em promoção"))).toHaveLength(0);
  });

  it("teste grátis terminando: notificação e e-mail", async () => {
    const c = await entrar();
    const r = await c.assinar({ plano: "premium", teste_gratis: true, cartao: CARTAO });
    expect(r.status, r.text).toBe(201);
    await c.avancar({ dias: 6 });
    const l = await c.lista();
    expect(l.itens.map((n) => n.tipo)).toContain("teste_terminando");
    const email = (await caixa()).find((m) => m.assunto === "Seu teste grátis termina amanhã");
    expect(email?.corpo_texto).toContain("Premium");
    expect(email?.corpo_texto).toContain("R$ 49,90");
  });
});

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

describe.each(CASOS)("bugs das notificações: $nome", ({ usuario, env, bug }) => {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  let c: ReturnType<typeof cliente>;

  beforeAll(async () => {
    app = await createTestApp({ env });
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => {
    await truncateAll(prisma);
    c = cliente(server, (await login(server, usuario)).accessToken);
  });

  it("NTF_LIDA_NAO_PERSISTE: 'lida' responde 204 e só grava com o bug desligado; 'marcar todas' sempre grava", async () => {
    await c.comprar(VALE);
    const [n] = (await c.lista()).itens;
    expect((await c.ler(n!.id)).status).toBe(204);
    const depois = await c.lista();
    expect(depois.itens[0]!.lida).toBe(!bug);
    expect(depois.nao_lidas).toBe(bug ? 1 : 0);
    expect((await c.lerTodas()).status).toBe(204);
    expect((await c.lista()).nao_lidas).toBe(0);
    // Mesmo com o bug, um id inexistente continua 404.
    expect((await c.ler(randomUUID())).status).toBe(404);
  });

  it("NTF_AVISO_ATRASADO: o aluguel_vencendo só sai junto com o vencido", async () => {
    await c.lista();
    await c.avancar({ dias: 1 });
    expect(await c.tipos()).toEqual(bug ? [] : ["aluguel_vencendo"]);
    await c.avancar({ dias: 30 });
    // Depois do vencimento os dois existem nos dois casos; o que muda é quando o vencendo nasceu.
    expect((await c.tipos()).sort()).toEqual(["aluguel_vencendo", "aluguel_vencido"]);
  });

  it("NTF_IGNORA_PREFERENCIA: com Avisos desligada, o aviso de aluguel sai só com o bug ligado", async () => {
    await c.perfil({ avisos: false });
    await c.lista();
    // 30 dias: com o resilience_bug_user o NTF_AVISO_ATRASADO também vale, e o aviso só sai depois do vencimento.
    await c.avancar({ dias: 30 });
    expect((await c.tipos()).sort()).toEqual(bug ? ["aluguel_vencendo", "aluguel_vencido"] : []);
  });
});
