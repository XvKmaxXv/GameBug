// ⚠️ Os desvios deste módulo são PROPOSITAIS (gabarito do treino de QA): não corrija, não remova, não "limpe".
import type { BugDefinition } from "../catalog";

/** Bugs da área de catálogo (Etapa 2). Gabarito: spec da Etapa 2, seção 6. */
export const CATALOG_BUGS: readonly BugDefinition[] = [
  {
    code: "CAT_CAPA_TROCADA",
    area: "catalogo",
    type: "visual",
    severity: "media",
    description: "O jogo estrela-de-ferro mostra a capa de vale-dos-ecos, na listagem e no detalhe.",
    symptom: "Catálogo: capa de jogo trocada",
    frontend: true,
    scope: "sessao",
    presentationId: "a83f20c6d1b94e57",
  },
  {
    code: "CAT_PRECO_CORTADO",
    area: "catalogo",
    type: "visual",
    severity: "baixa",
    description:
      "No card da listagem, preços a partir de R$ 100,00 aparecem cortados por largura fixa sem quebra.",
    symptom: "Catálogo: preço cortado no card",
    frontend: true,
    scope: "sessao",
    presentationId: "3d9e71b0c5a2f846",
  },
  {
    code: "CAT_ESTRELAS_ARREDONDADAS",
    area: "catalogo",
    type: "visual",
    severity: "baixa",
    description:
      "As estrelas arredondam a nota para baixo (4,5 vira 4 estrelas, sem a meia); o número continua certo.",
    symptom: "Catálogo: estrelas não batem com a nota",
    frontend: true,
    scope: "sessao",
    presentationId: "e6047bd29c13a5f8",
  },
  {
    code: "CAT_BUSCA_LENTA",
    area: "catalogo",
    type: "desempenho",
    severity: "media",
    description: "A listagem com busca não vazia responde depois de 4 segundos.",
    symptom: "Catálogo: busca demora para responder",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "CAT_AVALIACOES_LENTAS",
    area: "catalogo",
    type: "desempenho",
    severity: "baixa",
    description: "A lista de avaliações de um jogo responde depois de 6 segundos.",
    symptom: "Catálogo: avaliações demoram para carregar",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "CAT_LISTA_FALHA_INTERMITENTE",
    area: "catalogo",
    type: "intermitente",
    severity: "alta",
    description: "A 3ª, 6ª, 9ª... listagem válida da sessão responde 503; tentar de novo funciona.",
    symptom: "Catálogo: lista de jogos falha de vez em quando",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "CAT_AVALIACAO_DUPLICADA",
    area: "catalogo",
    type: "intermitente",
    severity: "media",
    description:
      "A 2ª, 4ª... avaliação criada na sessão é gravada duas vezes (aparece duplicada e conta duas vezes na média).",
    symptom: "Catálogo: avaliação aparece duplicada",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "CAT_FILTRO_PRECO_EXCLUSIVO",
    area: "catalogo",
    type: "calculo",
    severity: "media",
    description:
      "O filtro preco_max usa menor que em vez de menor ou igual: jogos com preço igual ao limite somem.",
    symptom: "Catálogo: filtro de preço exclui o valor limite",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "CAT_ORDEM_NOTA_DESEMPATE",
    area: "catalogo",
    type: "funcional",
    severity: "baixa",
    description: "Na ordem por nota, os empates saem por nome de Z a A, e não de A a Z.",
    symptom: "Catálogo: desempate da ordem por nota invertido",
    frontend: false,
    scope: "sessao",
  },
  {
    code: "CAT_TOTAL_ERRADO",
    area: "catalogo",
    type: "api",
    severity: "media",
    description:
      "O campo total da listagem vem com 1 a menos (mínimo 0), e total_paginas é calculado do total errado.",
    symptom: "Catálogo: total de jogos da listagem incorreto",
    frontend: false,
    scope: "sessao",
  },
];

/**
 * Seeds do chaos_user que sorteiam os bugs que não estão em nenhum pacote (com CHAOS_BUG_COUNT=5 e o
 * catálogo de bugs da Etapa 3, com 26 sorteáveis). Encontradas por busca a partir de "cat-0001"; ficam no gabarito.
 */
export const CHAOS_SEEDS: Readonly<
  Record<"CAT_FILTRO_PRECO_EXCLUSIVO" | "CAT_ORDEM_NOTA_DESEMPATE" | "CAT_TOTAL_ERRADO", string>
> = {
  CAT_FILTRO_PRECO_EXCLUSIVO: "cat-0002",
  CAT_ORDEM_NOTA_DESEMPATE: "cat-0003",
  CAT_TOTAL_ERRADO: "cat-0004",
};
