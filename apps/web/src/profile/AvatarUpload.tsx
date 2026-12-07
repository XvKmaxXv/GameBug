import type { Profile } from "@gamebug/shared";
import { type ChangeEvent, useEffect, useState } from "react";
import { ApiError } from "@/api/client";
import { fieldErrors } from "@/api/errors";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { Avatar } from "./Avatar";
import {
  bumpAvatarVersion,
  currentAvatarVersion,
  removeAvatar,
  uploadAvatar,
  useAfterProfileChange,
} from "./api";

/** Foto de perfil: escolher envia na hora (sem validar no navegador: o servidor responde). */
export function AvatarUpload({
  perfil,
  aoIniciar,
}: {
  readonly perfil: Profile;
  /** Chamado quando um envio ou remoção começa (a página limpa os avisos de sucesso antigos). */
  readonly aoIniciar?: () => void;
}) {
  const afterChange = useAfterProfileChange();
  const [previa, setPrevia] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (previa) URL.revokeObjectURL(previa);
    },
    [previa],
  );

  // 422: a mensagem fixa vem em errors[arquivo]; nos demais (413...), no detail.
  // Um 413 sem detail veio de um proxy (HTML, não Problem Details): mostra a mensagem oficial do limite.
  const mensagem = (e: unknown) =>
    fieldErrors(e).arquivo ??
    (e instanceof ApiError && e.problem.detail
      ? e.problem.detail
      : e instanceof ApiError && e.status === 413
        ? t.perfil.envioGrande
        : t.perfil.erroFoto);

  const escolher = async (e: ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo) return;
    setErro(null);
    aoIniciar?.();
    setPrevia(URL.createObjectURL(arquivo));
    setEnviando(true);
    try {
      await uploadAvatar(arquivo);
      bumpAvatarVersion();
      await afterChange();
    } catch (falha) {
      setErro(mensagem(falha));
    } finally {
      setPrevia(null);
      setEnviando(false);
    }
  };

  const remover = async () => {
    setErro(null);
    aoIniciar?.();
    try {
      await removeAvatar();
      bumpAvatarVersion();
      await afterChange();
    } catch (falha) {
      setErro(mensagem(falha));
    }
  };

  return (
    <section aria-labelledby="perfil-foto" className="flex flex-col gap-3">
      <h2 id="perfil-foto" className="text-lg font-semibold text-white">
        {t.perfil.foto}
      </h2>
      <div className="flex items-center gap-4">
        {previa ? (
          <img src={previa} alt={t.perfil.previaAlt} className="h-16 w-16 rounded-full object-cover" />
        ) : (
          <Avatar
            nome={perfil.nome_exibicao}
            temAvatar={perfil.tem_avatar}
            versao={currentAvatarVersion()}
            tamanho={64}
          />
        )}
        <div className="flex flex-col gap-2">
          <label htmlFor="perfil-arquivo" className="text-sm font-medium">
            {t.perfil.enviarFoto}
          </label>
          <input
            id="perfil-arquivo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => void escolher(e)}
            className="text-sm text-slate-300"
          />
        </div>
      </div>
      {enviando && (
        <p role="status" className="text-sm text-slate-300">
          {t.perfil.enviando}
        </p>
      )}
      {perfil.tem_avatar && !enviando && (
        <div>
          <Button type="button" variant="outline" onClick={() => void remover()}>
            {t.perfil.removerFoto}
          </Button>
        </div>
      )}
      {erro && (
        <p role="alert" className="text-sm text-red-300">
          {erro}
        </p>
      )}
    </section>
  );
}
