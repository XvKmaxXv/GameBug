// ⚠️ Os desvios deste módulo são PROPOSITAIS (gabarito do treino de QA): não corrija, não remova, não "limpe".
import type { BugCatalog } from "./catalog";

export type PackName = "auth" | "checkout" | "rental" | "subscription" | "visual" | "slow" | "flaky";

/** Pacotes fixos de bugs dos usuários de teste (aluguel e assinatura ainda vazios). */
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
  rental: [],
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
