/** Dia de calendário em UTC (DD/MM/AAAA), para não mudar com o fuso do navegador. */
export const formatDay = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC" });

/** Data e hora em UTC, para prazos. */
export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "UTC", dateStyle: "short", timeStyle: "short" });
