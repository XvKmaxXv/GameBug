import { t } from "@/i18n/pt-BR";

/** Formatação das telas do admin: tudo em hora real, no horário de Brasília. */

const formatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** Um instante ISO como "DD/MM/AAAA HH:MM:SS" em `America/Sao_Paulo`. */
export function formatRealBr(iso: string): string {
  const partes = Object.fromEntries(formatter.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  return `${partes.day}/${partes.month}/${partes.year} ${partes.hour}:${partes.minute}:${partes.second}`;
}

/**
 * O deslocamento do relógio da sessão: "relógio da sessão: +3 dias 2 h". Só as partes não nulas entre
 * dias, horas e minutos (os segundos ficam de fora); 0 vira "sem deslocamento".
 */
export function formatOffset(segundos: number): string {
  const f = t.admin.formato;
  if (segundos === 0) return f.semDeslocamento;
  const sinal = segundos < 0 ? "-" : "+";
  const total = Math.abs(Math.trunc(segundos));
  const dias = Math.floor(total / 86400);
  const horas = Math.floor((total % 86400) / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  const partes = [
    dias > 0 ? f.dias(dias) : null,
    horas > 0 ? f.horas(horas) : null,
    minutos > 0 ? f.minutos(minutos) : null,
  ].filter(Boolean);
  return f.deslocamento(`${sinal}${partes.length > 0 ? partes.join(" ") : f.minutos(0)}`);
}

/** Segundos desde o login, como "+1 min 30 s" (para as surpresas). */
export function formatRelativo(segundos: number): string {
  const total = Math.max(0, Math.round(segundos));
  const horas = Math.floor(total / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  const resto = total % 60;
  const f = t.admin.formato;
  const partes = [
    horas > 0 ? f.horas(horas) : null,
    minutos > 0 ? f.minutos(minutos) : null,
    resto > 0 ? f.segundos(resto) : null,
  ].filter(Boolean);
  return `+${partes.length > 0 ? partes.join(" ") : f.segundos(0)}`;
}
