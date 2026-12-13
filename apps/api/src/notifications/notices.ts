import { type NotificationType, PLAN_NAME, type Plan, brasiliaDay, formatDayBr } from "@gamebug/shared";
import { brl } from "../commerce/emails";
import { describeCharge } from "../profile/history";

const HORA_MS = 3_600_000;
/** Janela dos avisos por data: 24 horas antes do vencimento ou do fim. */
export const JANELA_AVISO_MS = 24 * HORA_MS;

export interface NoticeInput {
  /** Preferência "Avisos de aluguel e assinatura". */
  avisos: boolean;
  rentals: { id: string; jogo: string; venceEm: Date; ativo: boolean }[];
  /** Teste grátis em andamento (sem cancelamento). `primeiraCobranca` é o dia `AAAA-MM-DD`; `valor` em reais. */
  trial: { id: string; plano: string; fimTeste: Date; primeiraCobranca: string; valor: number } | null;
  /** `valor` em reais. */
  charges: { id: string; tipo: string; plano: string; valor: number; status: string }[];
  paidOrders: { id: string; numero: string }[];
  /** Promoções dos jogos da lista de desejos; `preco` é o preço promocional, em reais. */
  promos: { gameId: number; slug: string; jogo: string; preco: number; fim: Date }[];
}

export interface NoticeDraft {
  chave: string;
  tipo: NotificationType;
  titulo: string;
  mensagem: string;
  link: string | null;
}

export interface NoticeOptions {
  /** ⚠️ NTF_AVISO_ATRASADO: o `aluguel_vencendo` só sai junto com o vencido. */
  atrasado: boolean;
  /** ⚠️ NTF_IGNORA_PREFERENCIA: os avisos saem mesmo com "Avisos" desligada. */
  ignoraPreferencia: boolean;
}

const ALUGUEIS = "/biblioteca?aba=alugados";
const ASSINATURA = "/assinatura";

/** "HH:MM" em Brasília. */
export function horaBr(instante: Date): string {
  return instante.toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

/** "DD/MM/AAAA" em Brasília. */
export const dataBr = (instante: Date): string => formatDayBr(brasiliaDay(instante));

const planoNome = (plano: string): string => PLAN_NAME[plano as Plan] ?? plano;

/** Está dentro das 24 horas antes de `fim` (inclusive o limite de 24 h exatas), e antes do fim. */
const naJanela = (agora: Date, fim: Date): boolean =>
  agora.getTime() < fim.getTime() && fim.getTime() - agora.getTime() <= JANELA_AVISO_MS;

/** Os avisos que valem agora, a partir do estado. Pura: quem grava decide o que já existe (pela `chave`). */
export function dueNotices(input: NoticeInput, agora: Date, opts: NoticeOptions): NoticeDraft[] {
  const out: NoticeDraft[] = [];
  const avisos = input.avisos || opts.ignoraPreferencia;

  if (avisos) {
    for (const r of input.rentals) {
      if (!r.ativo) continue;
      const vencido = agora.getTime() >= r.venceEm.getTime();
      const venceIso = r.venceEm.toISOString();
      if (vencido) {
        out.push({
          chave: `aluguel_vencido:${r.id}:${venceIso}`,
          tipo: "aluguel_vencido",
          titulo: "Seu aluguel terminou",
          mensagem: `O aluguel de ${r.jogo} terminou. Renove para continuar jogando.`,
          link: ALUGUEIS,
        });
      }
      // ⚠️ Bug proposital (NTF_AVISO_ATRASADO): o aviso de "vence amanhã" só sai depois do vencimento, junto com o vencido.
      const avisaAgora = opts.atrasado ? vencido : naJanela(agora, r.venceEm);
      if (avisaAgora) {
        out.push({
          chave: `aluguel_vencendo:${r.id}:${venceIso}`,
          tipo: "aluguel_vencendo",
          titulo: "Seu aluguel vence amanhã",
          mensagem: `O aluguel de ${r.jogo} vence em ${dataBr(r.venceEm)} às ${horaBr(r.venceEm)}.`,
          link: ALUGUEIS,
        });
      }
    }

    const t = input.trial;
    if (t && naJanela(agora, t.fimTeste)) {
      out.push({
        chave: `teste:${t.id}`,
        tipo: "teste_terminando",
        titulo: "Seu teste grátis termina amanhã",
        mensagem: `A primeira cobrança do plano ${planoNome(t.plano)} será em ${formatDayBr(t.primeiraCobranca)}.`,
        link: ASSINATURA,
      });
    }

    for (const c of input.charges) {
      const aprovada = c.status === "aprovada";
      out.push({
        chave: `cobranca:${c.id}`,
        tipo: aprovada ? "cobranca_aprovada" : "cobranca_recusada",
        titulo: aprovada ? "Cobrança da assinatura aprovada" : "Pagamento da assinatura recusado",
        mensagem: aprovada
          ? `${describeCharge(c.tipo, c.plano)}: ${brl(c.valor)}.`
          : "Atualize o pagamento para manter o acesso aos jogos do plano.",
        link: ASSINATURA,
      });
    }
  }

  for (const o of input.paidOrders) {
    out.push({
      chave: `pedido:${o.id}`,
      tipo: "pedido_confirmado",
      titulo: `Pedido ${o.numero} confirmado`,
      mensagem: "Seu pagamento foi aprovado.",
      link: `/pedidos/${o.id}`,
    });
  }

  for (const p of input.promos) {
    if (!naJanela(agora, p.fim)) continue;
    out.push({
      chave: `promo:${p.gameId}:${p.fim.toISOString()}`,
      tipo: "promocao_terminando",
      titulo: "Promoção termina amanhã",
      mensagem: `${p.jogo}, da sua lista de desejos, está por ${brl(p.preco)} até ${dataBr(p.fim)}.`,
      link: `/jogos/${p.slug}`,
    });
  }

  return out;
}
