// ⚠️ Os desvios deste módulo são PROPOSITAIS (gabarito do treino de QA): não corrija, não remova, não "limpe".
import type { BugDefinition } from "../catalog";

/** Bugs de notificações e incidentes (Etapa 7). Gabarito: spec da Etapa 7, seção 8. */
export const RESILIENCE_BUGS: readonly BugDefinition[] = [
  {
    code: "INC_CARRINHO_PERDIDO",
    area: "incidentes",
    type: "funcional",
    severity: "alta",
    description:
      "Na primeira requisição depois do fim de um `fora_do_ar` ou de uma `manutencao`, o carrinho da sessão é esvaziado (cupom incluso).",
    symptom: "Incidente: carrinho esvazia depois da queda",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "INC_RETRY_DUPLICA_PEDIDO",
    area: "incidentes",
    type: "funcional",
    severity: "critica",
    description:
      "Se um checkout foi cortado pela `queda_conexao`, repetir com a mesma `Idempotency-Key` cria um segundo pedido pago, em vez de devolver o primeiro.",
    symptom: "Incidente: tentar de novo após queda cobra duas vezes",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "INC_STATUS_500",
    area: "incidentes",
    type: "api",
    severity: "media",
    description:
      'No `fora_do_ar`, as ações que alteram dados (`POST`, `PUT`, `PATCH`, `DELETE`) respondem 500 "Erro interno.", sem `Retry-After`, em vez do 503. As leituras (`GET`) seguem com o 503.',
    symptom: "Incidente: queda responde 500 em vez de 503",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "INC_PEDIDO_FANTASMA",
    area: "incidentes",
    type: "funcional",
    severity: "alta",
    description:
      "No `pagamento_fora`, o `POST /api/checkout` responde 503, mas cria um pedido `recusado` com os itens do carrinho (o carrinho fica igual).",
    symptom: "Incidente: pedido criado durante a queda do pagamento",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "INC_LENTIDAO_SEM_FIM",
    area: "incidentes",
    type: "desempenho",
    severity: "media",
    description: "A lentidão continua por mais 60 s depois do fim do incidente.",
    symptom: "Incidente: lentidão continua depois do fim",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "NTF_LIDA_NAO_PERSISTE",
    area: "notificacoes",
    type: "funcional",
    severity: "media",
    description:
      '`POST /api/notifications/{id}/read` responde 204, mas não grava. Ao recarregar, a notificação volta a não lida. "Marcar todas" funciona.',
    symptom: "Notificações: lida volta a não lida",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "NTF_AVISO_ATRASADO",
    area: "notificacoes",
    type: "data",
    severity: "alta",
    description:
      "O `aluguel_vencendo` só é gerado depois que o aluguel venceu (junto com o `aluguel_vencido`).",
    symptom: "Notificações: aviso de aluguel chega depois do vencimento",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "NTF_IGNORA_PREFERENCIA",
    area: "notificacoes",
    type: "funcional",
    severity: "media",
    description:
      'Com "Avisos de aluguel e assinatura" desligada, os avisos de aluguel e assinatura continuam saindo.',
    symptom: "Notificações: avisos chegam com a preferência desligada",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "INC_TELA_BRANCA",
    area: "incidentes",
    type: "visual",
    severity: "critica",
    description:
      "No 503 de `manutencao`, a página atual é desmontada e sobra a tela vazia, sem aviso nem botão. Só volta recarregando, e o formulário preenchido se perde. No `fora_do_ar`, o aviso aparece normalmente.",
    symptom: "Incidente: tela branca quando o site cai",
    frontend: true,
    scope: "sessao",
    presentationId: "7604bdcbdcdd1eb8",
  },
  {
    code: "INC_SEM_RECUPERACAO",
    area: "incidentes",
    type: "funcional",
    severity: "alta",
    description:
      'O aviso de fora do ar não tenta de novo sozinho. "Tentar de novo" só funciona depois de recarregar a página.',
    symptom: "Incidente: site não volta sozinho depois da queda",
    frontend: true,
    scope: "sessao",
    presentationId: "2e2659d3746c7b95",
  },
  {
    code: "NTF_TOAST_REPETIDO",
    area: "notificacoes",
    type: "intermitente",
    severity: "media",
    description:
      "A cada reconexão do canal, a tela mostra de novo como toast todas as notificações não lidas.",
    symptom: "Notificações: toasts repetidos ao reconectar",
    frontend: true,
    scope: "sessao",
    presentationId: "43abd80a4445cbc5",
  },
  {
    code: "NTF_SEM_ANUNCIO",
    area: "notificacoes",
    type: "acessibilidade",
    severity: "media",
    description:
      'Os toasts ficam fora de região viva (`aria-live`), e o contador do sino não tem texto acessível ("3 não lidas").',
    symptom: "Notificações: avisos não são anunciados",
    frontend: true,
    scope: "sessao",
    presentationId: "6b9d0c73171aac80",
  },
];
