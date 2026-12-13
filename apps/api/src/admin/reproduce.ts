import type { AdminUserKind } from "@gamebug/shared";

export interface ReproduceInput {
  tipo_usuario: AdminUserKind;
  usuario: string;
  seed: string | null;
  /** Só para contas do cadastro: a conta tem bugs de autenticação. */
  contaComBugs: boolean;
}

/** Texto de "reproduzir" do detalhe da sessão: como entrar de novo com os mesmos bugs. */
export function reproduceText(s: ReproduceInput): string {
  switch (s.tipo_usuario) {
    case "chaos":
      return `Entre como \`${s.usuario}\` com a seed \`${s.seed}\`.`;
    case "incident":
      return (
        `Entre como \`${s.usuario}\` com a seed \`${s.seed}\`. A seed sorteia só os incidentes de surpresa; ` +
        "este usuário não tem bugs."
      );
    case "qa":
      return `Entre como \`${s.usuario}\`. Ele não tem bugs: é a referência.`;
    case "fixed":
      return "Esta sessão não tem seed; os bugs vêm do pacote fixo do usuário.";
    case "proprio":
      return (
        `Entre como \`${s.usuario}\`. Esta sessão não tem seed; os bugs vêm do pacote do usuário ` +
        "(uma mudança no pacote vale no próximo login)."
      );
    case "conta":
      return s.contaComBugs
        ? `Entre com a conta \`${s.usuario}\`. Contas do domínio \`@auth-bug.test\` recebem os bugs de ` +
            "autenticação; não há seed."
        : `Entre com a conta \`${s.usuario}\`. Contas fora do domínio \`@auth-bug.test\` não têm bugs; ` +
            "não há seed.";
  }
}
