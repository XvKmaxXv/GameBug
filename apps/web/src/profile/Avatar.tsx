import { t } from "@/i18n/pt-BR";
import { avatarUrl } from "./api";
import { initials } from "./initials";

interface AvatarProps {
  readonly nome: string;
  readonly temAvatar: boolean;
  readonly versao: number;
  /** Lado do círculo, em px. */
  readonly tamanho: number;
}

/** Foto de perfil ou, sem ela, as iniciais do nome. */
export function Avatar({ nome, temAvatar, versao, tamanho }: AvatarProps) {
  const estilo = { width: tamanho, height: tamanho, fontSize: Math.round(tamanho * 0.4) };
  if (temAvatar) {
    return (
      <img
        src={avatarUrl(versao)}
        alt={t.perfil.fotoAlt}
        style={estilo}
        className="shrink-0 rounded-full object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      style={estilo}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-violet-700 font-semibold text-white"
    >
      {initials(nome)}
    </span>
  );
}
