import { formatDayBr } from "@gamebug/shared";
import { brl } from "../commerce/emails";
import type { OutgoingEmail } from "../inbox/inbox.service";
import { dataBr, horaBr } from "./notices";

/** E-mails dos avisos por data, só para contas do cadastro (docs/produto/03-caixa-de-email.md). */

export interface NoticeEmailContext {
  /** Destinatário: o e-mail da conta. */
  readonly to: string;
  /** Origem pública do site, base dos links. */
  readonly origin: string;
  /** `now(session)`. */
  readonly sentAt: Date;
}

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function montar(
  ctx: NoticeEmailContext,
  subject: string,
  linhas: string[],
  caminho: string,
  rotuloLink: string,
): OutgoingEmail {
  const link = `${ctx.origin}${caminho}`;
  return {
    to: ctx.to,
    subject,
    bodyText: ["Olá!", linhas.join("\n"), `${rotuloLink}: ${link}`].join("\n\n"),
    bodyHtml:
      `<p>Olá!</p><p>${linhas.map(escape).join("<br>")}</p>` +
      `<p><a href="${escape(link)}">${escape(rotuloLink)}</a></p>`,
    links: [link],
    code: null,
    sentAt: ctx.sentAt,
  };
}

/** "Seu aluguel de <jogo> vence amanhã", com o `aluguel_vencendo`. */
export function rentalExpiringEmail(ctx: NoticeEmailContext, jogo: string, venceEm: Date): OutgoingEmail {
  return montar(
    ctx,
    `Seu aluguel de ${jogo} vence amanhã`,
    [`Jogo: ${jogo}`, `Vencimento: ${dataBr(venceEm)} às ${horaBr(venceEm)} (horário de Brasília)`],
    "/biblioteca?aba=alugados",
    "Ver meus aluguéis",
  );
}

/** "Seu teste grátis termina amanhã", com o `teste_terminando`. `valor` em reais. */
export function trialEndingEmail(
  ctx: NoticeEmailContext,
  plano: string,
  primeiraCobranca: string,
  valor: number,
): OutgoingEmail {
  return montar(
    ctx,
    "Seu teste grátis termina amanhã",
    [
      `Plano: ${plano}`,
      `Primeira cobrança: ${formatDayBr(primeiraCobranca)}`,
      `Valor da primeira cobrança: ${brl(valor)}`,
    ],
    "/assinatura",
    "Ver minha assinatura",
  );
}

/** "<jogo> em promoção até amanhã", com o `promocao_terminando`. Preços em reais. */
export function promoEndingEmail(
  ctx: NoticeEmailContext,
  p: { jogo: string; slug: string; preco: number; precoOriginal: number; fim: Date },
): OutgoingEmail {
  return montar(
    ctx,
    `${p.jogo} em promoção até amanhã`,
    [
      `Jogo: ${p.jogo}`,
      `Preço com a promoção: ${brl(p.preco)}`,
      `Preço antigo: ${brl(p.precoOriginal)}`,
      `A promoção termina em ${dataBr(p.fim)}.`,
    ],
    `/jogos/${p.slug}`,
    "Ver o jogo",
  );
}
