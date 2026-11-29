/** Textos dos e-mails da área de autenticação (docs/produto/03-caixa-de-email.md). */
export interface EmailContent {
  readonly subject: string;
  readonly bodyText: string;
  readonly bodyHtml: string;
  readonly links: string[];
  readonly code: string | null;
}

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function comCodigo(
  subject: string,
  nome: string,
  intro: string,
  code: string,
  link: string,
  validade: string,
) {
  return {
    subject,
    bodyText: `Olá, ${nome}!\n\n${intro}\n\nCódigo: ${code}\nOu abra o link: ${link}\n\n${validade}`,
    bodyHtml:
      `<p>Olá, ${escape(nome)}!</p><p>${escape(intro)}</p>` +
      `<p>Código: <strong>${code}</strong></p>` +
      `<p><a href="${escape(link)}">${escape(link)}</a></p><p>${escape(validade)}</p>`,
    links: [link],
    code,
  } satisfies EmailContent;
}

export const confirmacaoEmail = (nome: string, code: string, link: string) =>
  comCodigo(
    "Confirme seu cadastro no GameBug",
    nome,
    "Para ativar sua conta, use o código abaixo ou abra o link de confirmação.",
    code,
    link,
    "Válido por 24 horas.",
  );

export const novoCodigoEmail = (nome: string, code: string, link: string) =>
  comCodigo(
    "Seu novo código de confirmação",
    nome,
    "Aqui está um novo código de confirmação. O código anterior deixou de valer.",
    code,
    link,
    "Válido por 24 horas.",
  );

export const recuperacaoEmail = (nome: string, code: string, link: string) =>
  comCodigo(
    "Redefinição de senha",
    nome,
    "Recebemos um pedido para redefinir a sua senha. Use o código abaixo ou abra o link.",
    code,
    link,
    "Válido por 15 minutos.",
  );

export const senhaAlteradaEmail = (nome: string): EmailContent => ({
  subject: "Sua senha foi alterada",
  bodyText: `Olá, ${nome}!\n\nA senha da sua conta no GameBug foi alterada. As sessões abertas foram encerradas.`,
  bodyHtml:
    `<p>Olá, ${escape(nome)}!</p>` +
    "<p>A senha da sua conta no GameBug foi alterada. As sessões abertas foram encerradas.</p>",
  links: [],
  code: null,
});
