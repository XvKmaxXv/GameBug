// ⚠️ Os desvios deste módulo são PROPOSITAIS (gabarito do treino de QA): não corrija, não remova, não "limpe".
import type { BugCatalog } from "./catalog";

export type PackName =
  "auth" | "checkout" | "rental" | "subscription" | "profile" | "resilience" | "visual" | "slow" | "flaky";

/** Pacotes fixos de bugs dos usuários de teste. */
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
  subscription: [
    "SUB_UPGRADE_SEM_PROPORCIONAL",
    "SUB_DOWNGRADE_IMEDIATO",
    "SUB_TESTE_REPETIDO",
    "SUB_CANCELA_CORTA_ACESSO",
    "SUB_ANCORA_DERIVA",
    "SUB_TESTE_COBRA_CEDO",
    "SUB_RECUSA_MANTEM_ACESSO",
    "SUB_ALUGA_JOGO_DO_PLANO",
    "SUB_SELO_PLANO_TROCADO",
    "SUB_DIALOGO_SEM_FOCO",
    "SUB_ASSINAR_LENTO",
    "SUB_VALOR_EM_CENTAVOS",
  ],
  profile: [
    "PRF_ORDEM_NAO_SALVA",
    "PRF_AVATAR_SEM_LIMITE",
    "PRF_PREFERENCIA_NAO_PERSISTE",
    "PRF_HISTORICO_VALOR_TEXTO",
    "PRF_HISTORICO_PAGINA_REPETE",
    "PRF_NOME_UM_CARACTERE",
    "PRF_DESEJO_DUPLICADO",
    "PRF_PROMO_IGNORADA",
    "PRF_JOGO_TROCADO_NO_IFRAME",
    "PRF_ARRASTAR_SEM_TECLADO",
    "PRF_REMOVE_ITEM_ERRADO",
    "PRF_HISTORICO_TRANSBORDA",
  ],
  resilience: [
    "INC_CARRINHO_PERDIDO",
    "INC_RETRY_DUPLICA_PEDIDO",
    "INC_STATUS_500",
    "INC_PEDIDO_FANTASMA",
    "INC_LENTIDAO_SEM_FIM",
    "NTF_LIDA_NAO_PERSISTE",
    "NTF_AVISO_ATRASADO",
    "NTF_IGNORA_PREFERENCIA",
    "INC_TELA_BRANCA",
    "INC_SEM_RECUPERACAO",
    "NTF_TOAST_REPETIDO",
    "NTF_SEM_ANUNCIO",
  ],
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
