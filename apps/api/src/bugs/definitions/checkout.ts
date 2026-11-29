// ⚠️ Os desvios deste módulo são PROPOSITAIS (gabarito do treino de QA): não corrija, não remova, não "limpe".
import type { BugDefinition } from "../catalog";

/** Bugs da área de carrinho e compra (Etapa 3). Gabarito: spec da Etapa 3, seção 7. */
export const CHECKOUT_BUGS: readonly BugDefinition[] = [
  {
    code: "CHK_CUPOM_ACUMULA_PROMO",
    area: "checkout",
    type: "calculo",
    severity: "alta",
    description:
      "A base do cupom inclui os itens em promoção: o desconto sai maior, e o cupom não é recusado num carrinho só de promoções.",
    symptom: "Carrinho: cupom aplicado sobre jogos em promoção",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "CHK_TOTAL_CENTAVO",
    area: "checkout",
    type: "calculo",
    severity: "media",
    description:
      "O desconto percentual é calculado item a item e truncado, em vez de uma vez sobre a base com arredondamento: em certos carrinhos o total sai 1 centavo acima do certo.",
    symptom: "Carrinho: total diferente por 1 centavo com cupom",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "CHK_ACEITA_JOGO_COMPRADO",
    area: "checkout",
    type: "funcional",
    severity: "critica",
    description:
      "O campo na_biblioteca do detalhe do jogo vem false para jogos comprados: o Comprar fica ativo, o jogo entra no carrinho e o pagamento conclui e cobra de novo.",
    symptom: "Carrinho: jogo já comprado pode ser comprado de novo",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "CHK_UMAVEZ_REUTILIZAVEL",
    area: "checkout",
    type: "funcional",
    severity: "alta",
    description: "O cupom UMAVEZ vale de novo num segundo pedido pago.",
    symptom: "Checkout: cupom de uso único vale mais de uma vez",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "CHK_VALIDADE_PASSADA",
    area: "checkout",
    type: "validacao",
    severity: "alta",
    description:
      "Cartão com validade no passado é aceito: a tela não acusa o erro e a API aprova. Mês fora de 01 a 12 continua sendo recusado.",
    symptom: "Checkout: cartão vencido é aceito",
    frontend: true,
    scope: "sessao",
    presentationId: "396098738f7d43ec",
  },
  {
    code: "CHK_CUPOM_CAIXA_ESPACO",
    area: "checkout",
    type: "validacao",
    severity: "baixa",
    description:
      'O código do cupom só é aceito exatamente em maiúsculas e sem espaços: "bemvindo10" e "BEMVINDO10 " dão "Cupom inválido.".',
    symptom: "Carrinho: cupom recusado por caixa ou espaço",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "CHK_CONTADOR_DESATUALIZADO",
    area: "checkout",
    type: "visual",
    severity: "baixa",
    description:
      "Depois de remover um item, o número do ícone do carrinho não diminui até recarregar a página. Adicionar continua atualizando.",
    symptom: "Carrinho: contador do ícone não diminui ao remover",
    frontend: true,
    scope: "sessao",
    presentationId: "1f66f3e118956384",
  },
  {
    code: "CHK_CUPOM_LENTO",
    area: "checkout",
    type: "desempenho",
    severity: "media",
    description:
      'POST /api/cart/coupon responde depois de 8 segundos, e o botão "Aplicar" não mostra "Aplicando..." nem fica desativado nesse tempo.',
    symptom: "Carrinho: aplicar cupom demora sem indicação",
    frontend: true,
    scope: "sessao",
    presentationId: "df1c9e14b46a73dc",
  },
  {
    code: "CHK_PAGAMENTO_DUPLICADO",
    area: "checkout",
    type: "intermitente",
    severity: "critica",
    description:
      'O "Pagar" não fica desativado durante o envio e a tela gera uma chave de idempotência nova a cada clique. Na 2ª, 4ª... compra por cartão da sessão, o carrinho fica intacto por 3 segundos e um segundo POST /api/checkout nesse intervalo cria outro pedido pago.',
    symptom: "Checkout: pagamento cobrado em duplicidade",
    frontend: true,
    scope: "sessao",
    presentationId: "3245e7451d3bc928",
  },
  {
    code: "CHK_ERROS_SEM_ANUNCIO",
    area: "checkout",
    type: "acessibilidade",
    severity: "media",
    description:
      "Os erros do formulário de checkout aparecem na tela, mas não são ligados aos campos nem anunciados ao leitor de tela, e o foco não vai para o primeiro erro.",
    symptom: "Checkout: erros do formulário não são anunciados",
    frontend: true,
    scope: "sessao",
    presentationId: "4b65b37e359e494e",
  },
  {
    code: "CHK_STATUS_201_VIRA_200",
    area: "checkout",
    type: "api",
    severity: "baixa",
    description: "POST /api/checkout responde 200 em vez de 201 ao criar o pedido.",
    symptom: "Checkout: status HTTP da criação do pedido incorreto",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "CHK_PEDIDO_SEM_DESCONTO",
    area: "checkout",
    type: "api",
    severity: "media",
    description:
      "GET /api/orders/{id} vem sem o campo desconto_cupom. A lista e a tela continuam certas (a tela do detalhe calcula pelo subtotal e pelo total).",
    symptom: "Pedidos: detalhe sem o desconto do cupom",
    frontend: false,
    scope: "sessao",
  },
];
