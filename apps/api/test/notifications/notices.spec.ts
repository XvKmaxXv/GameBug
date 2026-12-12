import { describe, expect, it } from "vitest";
import { dueNotices, type NoticeInput } from "../../src/notifications/notices";

const H = 3_600_000;
const SEM_BUGS = { atrasado: false, ignoraPreferencia: false };
const venceEm = new Date("2026-12-15T03:00:00.000Z"); // 00:00 de Brasília do dia 15
const fimTeste = new Date("2026-12-20T03:00:00.000Z");
const antes = (fim: Date, ms: number) => new Date(fim.getTime() - ms);

const base: NoticeInput = {
  avisos: true,
  rentals: [{ id: "r1", jogo: "Noite sem Lua", venceEm, ativo: true }],
  trial: { id: "t1", plano: "premium", fimTeste, primeiraCobranca: "2026-12-20", valor: 49.9 },
  charges: [
    { id: "c1", tipo: "assinatura", plano: "basico", valor: 29.9, status: "aprovada" },
    { id: "c2", tipo: "renovacao", plano: "premium", valor: 49.9, status: "recusada" },
  ],
  paidOrders: [{ id: "o1", numero: "GB-0004" }],
  promos: [{ gameId: 11, slug: "pista-neon", jogo: "Pista Neon", preco: 39.9, fim: venceEm }],
};
const tipos = (i: NoticeInput, agora: Date, o = SEM_BUGS) => dueNotices(i, agora, o).map((n) => n.tipo);
const so = (parte: Partial<NoticeInput>): NoticeInput => ({
  avisos: true,
  rentals: [],
  trial: null,
  charges: [],
  paidOrders: [],
  promos: [],
  ...parte,
});

describe("dueNotices", () => {
  it("aluguel: fora da janela não avisa; dentro avisa (24 h exatas incluídas); vencido só o vencido", () => {
    const i = so({ rentals: base.rentals });
    expect(tipos(i, antes(venceEm, 24 * H + 1))).toEqual([]);
    expect(tipos(i, antes(venceEm, 24 * H))).toEqual(["aluguel_vencendo"]);
    expect(tipos(i, antes(venceEm, 1))).toEqual(["aluguel_vencendo"]);
    expect(tipos(i, venceEm)).toEqual(["aluguel_vencido"]);
    expect(tipos(i, new Date(venceEm.getTime() + 30 * 86_400_000))).toEqual(["aluguel_vencido"]);
  });

  it("aluguel inativo (encerrado, agendado ou antigo) não gera aviso", () => {
    const i = so({ rentals: [{ ...base.rentals[0]!, ativo: false }] });
    expect(tipos(i, antes(venceEm, H))).toEqual([]);
    expect(tipos(i, venceEm)).toEqual([]);
  });

  it("renovar muda o vencimento e gera outra chave", () => {
    const novo = new Date(venceEm.getTime() + 3 * 86_400_000);
    const a = dueNotices(so({ rentals: base.rentals }), venceEm, SEM_BUGS)[0]!;
    const b = dueNotices(so({ rentals: [{ ...base.rentals[0]!, venceEm: novo }] }), novo, SEM_BUGS)[0]!;
    expect(a.chave).toBe(`aluguel_vencido:r1:${venceEm.toISOString()}`);
    expect(b.chave).toBe(`aluguel_vencido:r1:${novo.toISOString()}`);
  });

  it("teste grátis: só na janela de 24 h e antes do fim", () => {
    const i = so({ trial: base.trial });
    expect(tipos(i, antes(fimTeste, 24 * H + 1))).toEqual([]);
    expect(tipos(i, antes(fimTeste, 24 * H))).toEqual(["teste_terminando"]);
    expect(tipos(i, fimTeste)).toEqual([]);
    expect(dueNotices(i, antes(fimTeste, H), SEM_BUGS)[0]!.chave).toBe("teste:t1");
  });

  it("cada cobrança gera aprovada ou recusada, com a chave da cobrança", () => {
    const r = dueNotices(so({ charges: base.charges }), venceEm, SEM_BUGS);
    expect(r.map((n) => [n.chave, n.tipo])).toEqual([
      ["cobranca:c1", "cobranca_aprovada"],
      ["cobranca:c2", "cobranca_recusada"],
    ]);
  });

  it.each([
    ["assinatura", "Assinatura — plano Básico: R$ 29,90."],
    ["renovacao", "Renovação — plano Básico: R$ 29,90."],
    ["upgrade", "Upgrade — plano Básico: R$ 29,90."],
    ["pendencia", "Pagamento da pendência — plano Básico: R$ 29,90."],
  ])("descrição da cobrança %s", (tipo, mensagem) => {
    const [n] = dueNotices(
      so({ charges: [{ id: "x", tipo, plano: "basico", valor: 29.9, status: "aprovada" }] }),
      venceEm,
      SEM_BUGS,
    );
    expect(n!.mensagem).toBe(mensagem);
  });

  it("pedido pago gera pedido_confirmado com o link do pedido", () => {
    expect(dueNotices(so({ paidOrders: base.paidOrders }), venceEm, SEM_BUGS)).toEqual([
      {
        chave: "pedido:o1",
        tipo: "pedido_confirmado",
        titulo: "Pedido GB-0004 confirmado",
        mensagem: "Seu pagamento foi aprovado.",
        link: "/pedidos/o1",
      },
    ]);
  });

  it("promoção da lista: janela de 24 h, chave com o fim, promoção acabada não avisa", () => {
    const i = so({ promos: base.promos });
    expect(tipos(i, antes(venceEm, 24 * H + 1))).toEqual([]);
    expect(tipos(i, antes(venceEm, 24 * H))).toEqual(["promocao_terminando"]);
    expect(tipos(i, venceEm)).toEqual([]);
    expect(tipos(i, new Date(venceEm.getTime() + 5 * 86_400_000))).toEqual([]);
    expect(dueNotices(i, antes(venceEm, H), SEM_BUGS)[0]!.chave).toBe(`promo:11:${venceEm.toISOString()}`);
  });

  it("avisos desligados tira os 5 tipos de aluguel e assinatura e deixa pedido e promoção", () => {
    const agora = antes(venceEm, H);
    const tudo = { ...base, avisos: true, trial: { ...base.trial!, fimTeste: antes(venceEm, -H) } };
    // Aluguel vencendo, vencido (outro aluguel), teste, cobrança aprovada e recusada, mais pedido e promoção.
    const ligado: NoticeInput = {
      ...tudo,
      rentals: [...tudo.rentals, { id: "r2", jogo: "Outro", venceEm: antes(agora, 1), ativo: true }],
    };
    expect(new Set(tipos(ligado, agora))).toEqual(
      new Set([
        "aluguel_vencendo",
        "aluguel_vencido",
        "teste_terminando",
        "cobranca_aprovada",
        "cobranca_recusada",
        "pedido_confirmado",
        "promocao_terminando",
      ]),
    );
    expect(tipos({ ...ligado, avisos: false }, agora)).toEqual(["pedido_confirmado", "promocao_terminando"]);
  });

  it("NTF_AVISO_ATRASADO muda só o vencendo: sai junto com o vencido", () => {
    const i = so({ rentals: base.rentals });
    const atrasado = { ...SEM_BUGS, atrasado: true };
    expect(tipos(i, antes(venceEm, H), atrasado)).toEqual([]);
    expect(tipos(i, venceEm, atrasado).sort()).toEqual(["aluguel_vencendo", "aluguel_vencido"]);
    // Os outros tipos não mudam.
    const agora = antes(fimTeste, H);
    expect(tipos(so({ trial: base.trial }), agora, atrasado)).toEqual(["teste_terminando"]);
  });

  it("NTF_IGNORA_PREFERENCIA muda só o filtro de avisos", () => {
    const i = { ...base, avisos: false };
    const agora = antes(venceEm, H);
    const ignora = { ...SEM_BUGS, ignoraPreferencia: true };
    expect(tipos(i, agora)).toEqual(["pedido_confirmado", "promocao_terminando"]);
    expect(tipos(i, agora, ignora)).toEqual(tipos({ ...base, avisos: true }, agora));
  });

  it("textos exatos do aluguel (data e hora de Brasília) e da cobrança", () => {
    const [v] = dueNotices(so({ rentals: base.rentals }), antes(venceEm, H), SEM_BUGS);
    expect(v).toEqual({
      chave: `aluguel_vencendo:r1:${venceEm.toISOString()}`,
      tipo: "aluguel_vencendo",
      titulo: "Seu aluguel vence amanhã",
      mensagem: "O aluguel de Noite sem Lua vence em 15/12/2026 às 00:00.",
      link: "/biblioteca?aba=alugados",
    });
    const tarde = new Date("2026-12-15T20:30:00.000Z");
    const [t] = dueNotices(
      so({ rentals: [{ ...base.rentals[0]!, venceEm: tarde }] }),
      antes(tarde, H),
      SEM_BUGS,
    );
    expect(t!.mensagem).toBe("O aluguel de Noite sem Lua vence em 15/12/2026 às 17:30.");

    const [c] = dueNotices(so({ charges: [base.charges[0]!] }), venceEm, SEM_BUGS);
    expect(c).toEqual({
      chave: "cobranca:c1",
      tipo: "cobranca_aprovada",
      titulo: "Cobrança da assinatura aprovada",
      mensagem: "Assinatura — plano Básico: R$ 29,90.",
      link: "/assinatura",
    });
    const [r] = dueNotices(so({ charges: [base.charges[1]!] }), venceEm, SEM_BUGS);
    expect(r).toMatchObject({
      titulo: "Pagamento da assinatura recusado",
      mensagem: "Atualize o pagamento para manter o acesso aos jogos do plano.",
    });
  });

  it("textos do teste, do vencido e da promoção", () => {
    const [t] = dueNotices(so({ trial: base.trial }), antes(fimTeste, H), SEM_BUGS);
    expect(t).toMatchObject({
      titulo: "Seu teste grátis termina amanhã",
      mensagem: "A primeira cobrança do plano Premium será em 20/12/2026.",
      link: "/assinatura",
    });
    const [v] = dueNotices(so({ rentals: base.rentals }), venceEm, SEM_BUGS);
    expect(v).toMatchObject({
      titulo: "Seu aluguel terminou",
      mensagem: "O aluguel de Noite sem Lua terminou. Renove para continuar jogando.",
    });
    const [p] = dueNotices(so({ promos: base.promos }), antes(venceEm, H), SEM_BUGS);
    expect(p).toMatchObject({
      titulo: "Promoção termina amanhã",
      mensagem: "Pista Neon, da sua lista de desejos, está por R$ 39,90 até 15/12/2026.",
      link: "/jogos/pista-neon",
    });
  });
});
