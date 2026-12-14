const FUSO = "America/Sao_Paulo";

/** Dia de um instante (DD/MM/AAAA) no horário de Brasília. */
export const formatDay = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: FUSO });

/** Data e hora de um instante no horário de Brasília. */
export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" });

/** Data e hora com segundos ("DD/MM/AAAA, HH:MM:SS") de um instante no horário de Brasília. */
export const formatDateTimeSeconds = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: FUSO });
