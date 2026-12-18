import type { Profile } from "@gamebug/shared";
import { type ChangeEvent, useEffect, useState } from "react";
import { ApiError, NetworkError } from "@/api/client";
import { fieldErrors } from "@/api/errors";
import { Button } from "@/components/ui/button";
import { RetryButton } from "@/incidents/RetryButton";
import { useRetry } from "@/incidents/useRetry";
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
  limparErro = 0,
}: {
  readonly perfil: Profile;
  /** Chamado quando um envio ou remoção começa (a página limpa os avisos de sucesso antigos). */
  readonly aoIniciar?: () => void;
  /** Muda quando outra ação da tela (salvar o perfil) começa: o erro antigo da foto sai. */
  readonly limparErro?: number;
}) {
  const afterChange = useAfterProfileChange();
  const [previa, setPrevia] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const retry = useRetry();

  useEffect(() => {
    setErro(null);
    retry.limpar();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só reage ao sinal da página
  }, [limparErro]);

  useEffect(
    () => () => {
      if (previa) URL.revokeObjectURL(previa);
    },
    [previa],
  );

  // 422: a mensagem fixa vem em errors[arquivo]; nos demais (413...), no detail.
  // Um 413 sem detail veio de um proxy (HTML, não Problem Details): mostra a mensagem oficial do limite.
  const mensagem = (e: unknown) =>
    (e instanceof NetworkError ? t.conexao.semResposta : undefined) ??
    fieldErrors(e).arquivo ??
    (e instanceof ApiError && e.problem.detail
      ? e.problem.detail
      : e instanceof ApiError && e.status === 413
        ? t.perfil.envioGrande
        : t.perfil.erroFoto);

  const escolher = (e: ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (arquivo) void enviar(arquivo);
  };

  // Enviar a mesma foto de novo, ou remover sem foto (204), não muda nada: dá para repetir depois de reler.
  const enviar = async (arquivo: File): Promise<void> => {
    setErro(null);
    retry.limpar();
    aoIniciar?.();
    setPrevia(URL.createObjectURL(arquivo));
    setEnviando(true);
    try {
      await uploadAvatar(arquivo);
      bumpAvatarVersion();
      await afterChange();
    } catch (falha) {
      setErro(mensagem(falha));
      retry.falhou(falha, () => enviar(arquivo));
    } finally {
      setPrevia(null);
      setEnviando(false);
    }
  };

  const remover = async (): Promise<void> => {
    setErro(null);
    retry.limpar();
    aoIniciar?.();
    try {
      await removeAvatar();
      bumpAvatarVersion();
      await afterChange();
    } catch (falha) {
      setErro(mensagem(falha));
      retry.falhou(falha, remover);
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
          {/* O seletor nativo fica escondido (mas focável); o rótulo, com cara de botão, abre a escolha. */}
          <input
            id="perfil-arquivo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={escolher}
            className="peer sr-only"
          />
          <label
            htmlFor="perfil-arquivo"
            className="cursor-pointer self-start rounded-md border border-slate-700 px-3 py-2 text-sm font-medium text-slate-100 hover:bg-slate-800 peer-focus-visible:outline-2 peer-focus-visible:outline-violet-400"
          >
            {t.perfil.enviarFoto}
          </label>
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
      {erro && <RetryButton retry={retry} disabled={enviando} />}
    </section>
  );
}
