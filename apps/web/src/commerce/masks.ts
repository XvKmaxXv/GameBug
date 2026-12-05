/** Máscaras dos campos do checkout: aceitam o texto digitado ou colado, com ou sem máscara. */

const digitos = (v: string, max: number) => v.replace(/\D/g, "").slice(0, max);

/** `000.000.000-00`. */
export function maskCpf(v: string): string {
  const d = digitos(v, 11);
  return (
    [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9)].filter(Boolean).join(".") +
    (d.length > 9 ? `-${d.slice(9)}` : "")
  );
}

/** `0000 0000 0000 0000`. */
export function maskCard(v: string): string {
  return (digitos(v, 16).match(/\d{1,4}/g) ?? []).join(" ");
}

/** `MM/AA`. */
export function maskExpiry(v: string): string {
  const d = digitos(v, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}

/** `000`. */
export function maskCvv(v: string): string {
  return digitos(v, 3);
}

/** `DD/MM/AAAA`. */
export function maskDate(v: string): string {
  const d = digitos(v, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join("/");
}
