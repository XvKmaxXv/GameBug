// ⚠️ Os desvios deste módulo são PROPOSITAIS (gabarito do treino de QA): não corrija, não remova, não "limpe".
import type { BugDefinition } from "../catalog";

/** Bugs da área de aluguel (Etapa 4). Gabarito: spec da Etapa 4, seção 7. */
export const RENTAL_BUGS: readonly BugDefinition[] = [
  {
    code: "RNT_VENCE_DIA_ANTES",
    area: "rental",
    type: "data",
    severity: "alta",
    description:
      "O vencimento é calculado com N − 1 dias: um aluguel de 3 dias vence um dia antes. A tela mostra a data errada e o acesso acaba antes.",
    symptom: "Aluguel: vencimento um dia antes do certo",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "RNT_VIRADA_UTC",
    area: "rental",
    type: "data",
    severity: "alta",
    description:
      "O vencimento usa a meia-noite UTC: o aluguel acaba às 21:00 do último dia (horário de Brasília), e vence_em sai 3 h adiantado.",
    symptom: "Aluguel: acaba às 21h do último dia",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "RNT_RENOVA_DE_HOJE",
    area: "rental",
    type: "funcional",
    severity: "alta",
    description:
      "A renovação soma os dias a partir de hoje, não do vencimento: renovar perde os dias que faltavam.",
    symptom: "Aluguel: renovar perde os dias que faltavam",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "RNT_EXPIRADO_JOGA",
    area: "rental",
    type: "funcional",
    severity: "alta",
    description:
      'POST /api/library/{jogo_id}/play de um aluguel expirado responde 200. A lista mostra "Expirado", mas o "Jogar" funciona.',
    symptom: "Biblioteca: jogo alugado expirado ainda abre",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "RNT_INICIO_PASSADO",
    area: "rental",
    type: "validacao",
    severity: "media",
    description:
      'O calendário deixa escolher dias antes de hoje, e a API aceita inicio no passado: o aluguel começa "ontem" e vence antes do esperado.',
    symptom: "Aluguel: início em data passada é aceito",
    frontend: true,
    scope: "sessao",
    presentationId: "96ffede217157b47",
  },
  {
    code: "RNT_PRECO_PERIODO",
    area: "rental",
    type: "calculo",
    severity: "alta",
    description:
      "O aluguel de 14 dias é cobrado pelo preço de 7. A tela do detalhe mostra o preço certo; carrinho, checkout e pedido, o errado.",
    symptom: "Aluguel: preço de 14 dias cobrado como o de 7",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "RNT_CUPOM_NO_ALUGUEL",
    area: "rental",
    type: "calculo",
    severity: "media",
    description:
      "A base do cupom inclui os aluguéis: o desconto sai maior, e o cupom é aceito num carrinho só de aluguéis.",
    symptom: "Aluguel: cupom vale sobre jogos alugados",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "RNT_DATA_FORMATO_US",
    area: "rental",
    type: "visual",
    severity: "baixa",
    description:
      'Na aba "Alugados", as datas aparecem como MM/DD/AAAA ("Vence em 12/08/2026" para 8 de dezembro). Só aparece com dia ≤ 12.',
    symptom: "Biblioteca: datas dos alugueis em formato americano",
    frontend: true,
    scope: "sessao",
    presentationId: "331b5294b70bdb81",
  },
  {
    code: "RNT_TOTAL_NAO_ATUALIZA",
    area: "rental",
    type: "funcional",
    severity: "media",
    description:
      'Trocar o período de um aluguel no carrinho muda o item, mas o total não atualiza até recarregar a página. O checkout cobra o valor certo (o servidor recalcula), então o "preço mudou" (409) aparece.',
    symptom: "Aluguel: total do carrinho não muda ao trocar o período",
    frontend: true,
    scope: "sessao",
    presentationId: "505b6ef61a83673e",
  },
  {
    code: "RNT_CALENDARIO_SEM_TECLADO",
    area: "rental",
    type: "acessibilidade",
    severity: "media",
    description:
      "O calendário não responde às setas nem ao Esc, os dias não têm nome acessível (só o número) e os desativados não são anunciados como indisponíveis.",
    symptom: "Aluguel: calendário sem suporte a teclado",
    frontend: true,
    scope: "sessao",
    presentationId: "783b34a699cafa1d",
  },
  {
    code: "RNT_LISTA_LENTA",
    area: "rental",
    type: "desempenho",
    severity: "media",
    description:
      'GET /api/rentals e a aba "Alugados" demoram 6 s (GET /api/library não é afetado), e a aba não mostra carregamento: aparece "Você ainda não alugou jogos" até chegar a resposta.',
    symptom: "Biblioteca: aba Alugados demora sem indicação",
    frontend: true,
    scope: "sessao",
    presentationId: "0c2e3b8b05a9cc56",
  },
  {
    code: "RNT_DIAS_RESTANTES_NEGATIVO",
    area: "rental",
    type: "api",
    severity: "baixa",
    description:
      "GET /api/rentals devolve dias_restantes negativo para aluguéis expirados (−2 para um que venceu há 2 dias), em vez de 0. A tela continua certa.",
    symptom: "Aluguel: dias restantes negativo na API",
    frontend: false,
    scope: "sessao",
  },
];
