// ⚠️ Os desvios deste módulo são PROPOSITAIS (gabarito do treino de QA): não corrija, não remova, não "limpe".
import type { BugDefinition } from "../catalog";

/** Bugs da área de assinatura (Etapa 5). Gabarito: spec da Etapa 5, seção 7. */
export const SUBSCRIPTION_BUGS: readonly BugDefinition[] = [
  {
    code: "SUB_UPGRADE_SEM_PROPORCIONAL",
    area: "subscription",
    type: "calculo",
    severity: "alta",
    description:
      "O upgrade cobra a diferença cheia entre os planos (R$ 20,00), sem proporcional aos dias restantes do período.",
    symptom: "Assinatura: upgrade cobra a diferença cheia",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "SUB_DOWNGRADE_IMEDIATO",
    area: "subscription",
    type: "funcional",
    severity: "alta",
    description:
      'O downgrade vale na hora: o assinante Premium perde os jogos Premium antes do fim do período que já pagou. A tela não mostra "Muda para Básico em...".',
    symptom: "Assinatura: downgrade vale na hora",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "SUB_TESTE_REPETIDO",
    area: "subscription",
    type: "validacao",
    severity: "alta",
    description:
      'Depois de encerrar uma assinatura, o teste grátis é aceito de novo, e o botão "Começar teste grátis" continua na tela.',
    symptom: "Assinatura: teste grátis aceito de novo",
    frontend: true,
    scope: "sessao",
    presentationId: "0142ee5596f7fe9b",
  },
  {
    code: "SUB_CANCELA_CORTA_ACESSO",
    area: "subscription",
    type: "funcional",
    severity: "alta",
    description:
      'Cancelar corta o acesso aos jogos do plano na hora, embora a assinatura diga "Acesso até DD/MM/AAAA".',
    symptom: "Biblioteca: cancelar corta o acesso na hora",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "SUB_ANCORA_DERIVA",
    area: "subscription",
    type: "data",
    severity: "media",
    description:
      "No mês sem o dia âncora, a cobrança cai no último dia, e a âncora passa a ser esse dia: 31/01 → 28/02 → 28/03 (deveria voltar a 31/03).",
    symptom: "Assinatura: dia da cobrança deriva depois de mês curto",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "SUB_TESTE_COBRA_CEDO",
    area: "subscription",
    type: "data",
    severity: "alta",
    description: "O teste grátis de 7 dias cobra no 7º dia (hoje + 6), um dia antes do certo (hoje + 7).",
    symptom: "Assinatura: teste grátis cobra um dia antes",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "SUB_RECUSA_MANTEM_ACESSO",
    area: "subscription",
    type: "funcional",
    severity: "alta",
    description:
      'Com a renovação recusada (assinatura "pendente"), os jogos do plano continuam abrindo no "Jogar".',
    symptom: "Biblioteca: pagamento pendente não bloqueia o jogo",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "SUB_ALUGA_JOGO_DO_PLANO",
    area: "subscription",
    type: "funcional",
    severity: "media",
    description: "Deixa alugar e pagar um jogo que já está incluso na assinatura ativa.",
    symptom: "Aluguel: jogo incluso na assinatura pode ser alugado",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "SUB_SELO_PLANO_TROCADO",
    area: "subscription",
    type: "visual",
    severity: "media",
    description:
      'No comparativo de planos, o selo "Seu plano" aparece no Básico para assinantes Premium (e vice-versa).',
    symptom: "Assinatura: selo Seu plano no plano errado",
    frontend: true,
    scope: "sessao",
    presentationId: "335f532dbea07fe9",
  },
  {
    code: "SUB_DIALOGO_SEM_FOCO",
    area: "subscription",
    type: "acessibilidade",
    severity: "media",
    description:
      "O diálogo de cancelamento não leva o foco para dentro, não prende o Tab, não fecha com Esc e não é anunciado como diálogo.",
    symptom: "Assinatura: diálogo de cancelamento sem foco nem teclado",
    frontend: true,
    scope: "sessao",
    presentationId: "c58f3173def4a423",
  },
  {
    code: "SUB_ASSINAR_LENTO",
    area: "subscription",
    type: "desempenho",
    severity: "media",
    description:
      'POST /api/subscription demora 6 s e o botão "Confirmar assinatura" não mostra carregamento nem fica desativado: o segundo clique recebe 409 "Você já tem uma assinatura.".',
    symptom: "Assinatura: confirmar assinatura demora sem indicação",
    frontend: true,
    scope: "sessao",
    presentationId: "5730e2d02a1753a7",
  },
  {
    code: "SUB_VALOR_EM_CENTAVOS",
    area: "subscription",
    type: "api",
    severity: "baixa",
    description:
      "GET /api/subscription devolve proxima_cobranca.valor em centavos (4990 em vez de 49.9). A tela continua certa.",
    symptom: "Assinatura: valor da próxima cobrança em centavos na API",
    frontend: false,
    scope: "sessao",
  },
];
