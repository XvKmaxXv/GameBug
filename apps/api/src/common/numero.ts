/**
 * Ordem numérica de números legíveis com o mesmo prefixo (`GB-0001`, `AS-0001`). O zero à esquerda vai só
 * até 4 dígitos, então a ordem do texto quebra em `GB-10000`; o número mais comprido é o maior.
 */
export function compararNumero(a: string, b: string): number {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
}
