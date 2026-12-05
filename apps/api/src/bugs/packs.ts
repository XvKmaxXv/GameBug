// ⚠️ Os desvios deste módulo são PROPOSITAIS (gabarito do treino de QA): não corrija, não remova, não "limpe".
import type { BugCatalog } from "./catalog";

export type PackName = "auth" | "checkout" | "rental" | "subscription" | "visual" | "slow" | "flaky";

/** Pacotes fixos de bugs dos usuários de teste (assinatura ainda vazio). */
export const PACKS: Readonly<Record<PackName, readonly string[]>> = {
  auth: [
    "AUTH_LOGOUT_NAO_REVOGA",
    "AUTH_INATIVIDADE_IGNORADA",
    "AUTH_RENOVACAO_INSTAVEL",
    "AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO",
  ],
  checkout: [
    "CHK_CUPOM_ACUMULA_PROMO",
    "CHK_TOTAL_CENTAVO",
    "CHK_ACEITA_JOGO_COMPRADO",
    "CHK_UMAVEZ_REUTILIZAVEL",
    "CHK_VALIDADE_PASSADA",
    "CHK_CUPOM_CAIXA_ESPACO",
    "CHK_CONTADOR_DESATUALIZADO",
    "CHK_CUPOM_LENTO",
    "CHK_PAGAMENTO_DUPLICADO",
    "CHK_ERROS_SEM_ANUNCIO",
    "CHK_STATUS_201_VIRA_200",
    "CHK_PEDIDO_SEM_DESCONTO",
  ],
  rental: [
    "RNT_VENCE_DIA_ANTES",
    "RNT_VIRADA_UTC",
    "RNT_RENOVA_DE_HOJE",
    "RNT_EXPIRADO_JOGA",
    "RNT_INICIO_PASSADO",
    "RNT_PRECO_PERIODO",
    "RNT_CUPOM_NO_ALUGUEL",
    "RNT_DATA_FORMATO_US",
    "RNT_TOTAL_NAO_ATUALIZA",
    "RNT_CALENDARIO_SEM_TECLADO",
    "RNT_LISTA_LENTA",
    "RNT_DIAS_RESTANTES_NEGATIVO",
  ],
  subscription: [],
  visual: ["CAT_CAPA_TROCADA", "CAT_PRECO_CORTADO", "CAT_ESTRELAS_ARREDONDADAS"],
  slow: ["CAT_BUSCA_LENTA", "CAT_AVALIACOES_LENTAS"],
  flaky: ["CAT_LISTA_FALHA_INTERMITENTE", "CAT_AVALIACAO_DUPLICADA"],
};

/** Lança Error se algum pacote citar um código que não existe no catálogo. */
export function validatePacks(
  catalog: BugCatalog,
  packs: Readonly<Record<string, readonly string[]>> = PACKS,
): void {
  const problemas: string[] = [];
  for (const [nome, codes] of Object.entries(packs)) {
    for (const code of codes) {
      if (!catalog.get(code)) problemas.push(`${nome}: ${code}`);
    }
  }
  if (problemas.length > 0) {
    throw new Error(`Pacotes com códigos inexistentes no catálogo: ${problemas.join(", ")}`);
  }
}
