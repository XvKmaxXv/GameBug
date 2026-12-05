import { type Order, formatDayBr } from "@gamebug/shared";
import type { OutgoingEmail } from "../inbox/inbox.service";

/** Textos dos e-mails do pedido (docs/produto/03-caixa-de-email.md). Valores em reais, como na API. */

/** Onde o e-mail aponta e quando foi enviado (`sentAt` = `now(session)`). */
export interface OrderEmailContext {
  /** Origem pública do site (`publicOrigin`), base do link `/pedidos/{id}`. */
  readonly origin: string;
  readonly sentAt: Date;
}

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** R$ 1.234,56 (sem espaço não separável, para o texto puro). */
export function brl(reais: number): string {
  const [inteiro, centavos] = reais.toFixed(2).split(".");
  return `R$ ${inteiro!.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${centavos}`;
}

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const linkDo = (order: Order, ctx: OrderEmailContext) => `${ctx.origin}/pedidos/${order.id}`;

/** " (Aluguel — 7 dias, de 05/12/2026 a 11/12/2026)" ou " (Renovação — 7 dias, até 14/12/2026)"; vazio na compra. */
function descricaoAluguel(i: Order["itens"][number]): string {
  if (i.tipo !== "aluguel" || i.dias === null || i.ultimo_dia === null) return "";
  const ate = formatDayBr(i.ultimo_dia);
  return i.inicio === null
    ? ` (Renovação — ${i.dias} dias, até ${ate})`
    : ` (Aluguel — ${i.dias} dias, de ${formatDayBr(i.inicio)} a ${ate})`;
}

/** Linhas de itens e totais, comuns aos dois e-mails. */
function resumo(order: Order): string[] {
  return [
    ...order.itens.map((i) => `- ${i.nome}${descricaoAluguel(i)}: ${brl(i.preco_pago)}`),
    `Subtotal: ${brl(order.subtotal)}`,
    ...(order.cupom ? [`Cupom ${order.cupom}: - ${brl(order.desconto_cupom)}`] : []),
    `Total: ${brl(order.total)}`,
  ];
}

function formaDePagamento(order: Order): string {
  const p = order.pagamento;
  return p.tipo === "cartao" ? `Cartão de crédito final ${p.final}, em ${p.parcelas}x sem juros` : "Pix";
}

function montar(
  order: Order,
  ctx: OrderEmailContext,
  subject: string,
  intro: string,
  blocos: string[][],
): OutgoingEmail {
  const link = linkDo(order, ctx);
  const todos = [[intro], ...blocos, [`Veja o pedido: ${link}`]];
  return {
    to: order.comprador_email,
    subject,
    bodyText: ["Olá!", ...todos.map((b) => b.join("\n"))].join("\n\n"),
    bodyHtml:
      "<p>Olá!</p>" +
      blocos.reduce((html, b) => html + `<p>${b.map(escape).join("<br>")}</p>`, `<p>${escape(intro)}</p>`) +
      `<p><a href="${escape(link)}">Veja o pedido</a></p>`,
    links: [link],
    code: null,
    sentAt: ctx.sentAt,
  };
}

/** "Pedido GB-XXXX confirmado": pedido pago (cartão aprovado ou Pix confirmado). */
export function orderConfirmedEmail(order: Order, ctx: OrderEmailContext): OutgoingEmail {
  return montar(
    order,
    ctx,
    `Pedido ${order.numero} confirmado`,
    `Seu pedido ${order.numero} foi confirmado. Os jogos já estão na sua biblioteca.`,
    [["Itens:", ...resumo(order)], [`Forma de pagamento: ${formaDePagamento(order)}`]],
  );
}

/** "Pague seu Pix: pedido GB-XXXX": pedido Pix criado, aguardando pagamento. */
export function pixPendingEmail(order: Order, ctx: OrderEmailContext): OutgoingEmail {
  if (order.pagamento.tipo !== "pix") throw new Error(`O pedido ${order.numero} não é Pix.`);
  const { codigo, expira_em } = order.pagamento;
  return montar(
    order,
    ctx,
    `Pague seu Pix: pedido ${order.numero}`,
    `Seu pedido ${order.numero} aguarda o pagamento por Pix. Pagamento fictício: ambiente de treino.`,
    [
      ["Código Pix copia e cola:", codigo],
      ["Itens:", ...resumo(order)],
      [`Prazo: 30 minutos, até ${dataHora(expira_em)} (horário de Brasília).`],
    ],
  );
}
