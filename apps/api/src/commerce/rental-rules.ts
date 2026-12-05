import { addDays, brasiliaDay, formatDayBr } from "@gamebug/shared";

export const JA_ALUGA = "Você já aluga este jogo. Use a renovação.";
export const SO_ALUGUEL_TEM_PERIODO = "Só aluguéis têm período.";
export const RENOVACAO_SEM_INICIO = "A renovação não tem data de início.";
export const INICIO_NO_PASSADO = "A data de início não pode ser no passado.";
export const INICIO_LONGE = "Escolha um início em até 30 dias.";
export const LIMITE_RENOVACAO = "A renovação passaria do limite de 60 dias.";
export const ALUGUEL_EXPIRADO = "Este aluguel expirou. Alugue de novo.";
export const INICIO_JA_PASSOU = "A data de início de um aluguel já passou. Escolha outra.";
export const ALUGUEL_NAO_ENCONTRADO = "Aluguel não encontrado.";

/** Maior distância, em dias a partir de hoje, do início de um aluguel novo. */
export const INICIO_MAX_DIAS = 30;
/** Maior distância, em dias a partir de hoje, do último dia coberto depois de uma renovação. */
export const RENOVACAO_MAX_DIAS = 60;

/** Último dia coberto de um aluguel (o vencimento é 00:00 do dia seguinte, em Brasília). */
export const ultimoDiaCoberto = (venceEm: Date): string => addDays(brasiliaDay(venceEm), -1);

export const ALUGUEL_EXPIROU_JOGAR = "Seu aluguel expirou.";
export const aluguelComecaEm = (inicio: string): string => `Seu aluguel começa em ${formatDayBr(inicio)}.`;
export const SEM_ACESSO = "Este jogo não está na sua biblioteca.";
