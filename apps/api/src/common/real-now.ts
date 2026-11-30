/**
 * Hora real injetável. Só para prazos que seguem a hora real (não o relógio da sessão), como a janela do
 * CHK_PAGAMENTO_DUPLICADO; os testes trocam por um relógio simulado, para não precisar esperar.
 */
export const REAL_NOW = Symbol("REAL_NOW");

export type RealNow = () => Date;

export const realNow: RealNow = () => new Date();
