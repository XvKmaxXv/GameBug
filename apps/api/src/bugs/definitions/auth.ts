// ⚠️ Os desvios deste módulo são PROPOSITAIS (gabarito do treino de QA): não corrija, não remova, não "limpe".
import type { BugDefinition } from "../catalog";

/** Bugs da área de autenticação (Etapa 1). Gabarito: spec da Etapa 1, seção 6. */
export const AUTH_BUGS: readonly BugDefinition[] = [
  {
    code: "AUTH_LOGOUT_NAO_REVOGA",
    area: "autenticacao",
    type: "api",
    severity: "alta",
    description:
      "O logout apaga os cookies e responde 204, mas não revoga nada no servidor: os tokens de acesso e de renovação anteriores continuam funcionando.",
    symptom: "Logout: sessão continua válida",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "AUTH_INATIVIDADE_IGNORADA",
    area: "autenticacao",
    type: "funcional",
    severity: "media",
    description: "O guard não aplica a inatividade de 30 minutos. A duração máxima continua valendo.",
    symptom: "Sessão: inatividade não desloga",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "AUTH_RENOVACAO_INSTAVEL",
    area: "autenticacao",
    type: "intermitente",
    severity: "media",
    description:
      "A 3ª, 6ª, 9ª... tentativa de renovação da sessão responde 401 sem trocar o token; repetir a renovação funciona.",
    symptom: "Sessão: renovação falha de vez em quando",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO",
    area: "autenticacao",
    type: "acessibilidade",
    severity: "baixa",
    description: "O aviso de sessão expirada aparece sem role=alert: o leitor de tela não o anuncia.",
    symptom: "Login: aviso de sessão expirada não é anunciado",
    frontend: true,
    scope: "sessao",
    presentationId: "5c1e9a07d3b24f68",
  },
  {
    code: "AUTH_CODIGO_RESET_EXPIRA_CEDO",
    area: "autenticacao",
    type: "funcional",
    severity: "media",
    description:
      "O código e o link de recuperação de senha expiram em 5 minutos no relógio da conta, e não em 15. O e-mail continua dizendo 15.",
    symptom: "Senha: código de recuperação expira antes do prazo",
    frontend: false,
    scope: "conta",
  },
  {
    code: "AUTH_EMAIL_DUPLICADO",
    area: "autenticacao",
    type: "validacao",
    severity: "media",
    description:
      "O cadastro não normaliza o e-mail: Ana@... e ana@... viram duas contas; login, confirmação, recuperação e relógio da conta usam o e-mail exato.",
    symptom: "Cadastro: e-mail duplicado aceito",
    frontend: false,
    scope: "conta",
  },
];
