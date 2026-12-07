/** Iniciais do nome: primeira letra da primeira e da última palavra, em maiúsculas; vazio vira "?". */
export function initials(nome: string): string {
  const palavras = nome.trim().split(/\s+/).filter(Boolean);
  const primeira = palavras[0];
  const ultima = palavras[palavras.length - 1];
  if (!primeira || !ultima) return "?";
  const letra = (p: string) => (Array.from(p)[0] ?? "").toLocaleUpperCase("pt-BR");
  return palavras.length === 1 ? letra(primeira) : letra(primeira) + letra(ultima);
}
