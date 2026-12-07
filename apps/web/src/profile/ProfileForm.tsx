import type { Profile } from "@gamebug/shared";
import { type FormEvent, useEffect, useState } from "react";
import { ApiError } from "@/api/client";
import { Field } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { updateProfile, useAfterProfileChange } from "./api";

const campoClass =
  "w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-violet-400 focus:outline-none";

/** Dados do perfil: usuário/e-mail (só leitura), nome de exibição e bio. O servidor valida. */
export function ProfileForm({
  perfil,
  limparAviso = 0,
}: {
  readonly perfil: Profile;
  /** Muda quando outra ação da tela (a foto) começa: o aviso de sucesso antigo sai. */
  readonly limparAviso?: number;
}) {
  const afterChange = useAfterProfileChange();
  const [nome, setNome] = useState(perfil.nome_exibicao);
  const [bio, setBio] = useState(perfil.bio);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [mensagem, setMensagem] = useState<{ ok: boolean; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);

  // "Perfil atualizado." é um aviso passageiro: sai quando outra ação começa ou quando um campo é editado.
  useEffect(() => {
    setMensagem((m) => (m?.ok ? null : m));
  }, [limparAviso]);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    setErros({});
    setMensagem(null);
    try {
      await updateProfile({ nome_exibicao: nome, bio });
      await afterChange();
      setMensagem({ ok: true, texto: t.perfil.atualizado });
    } catch (erro) {
      if (erro instanceof ApiError && erro.status === 422 && erro.problem.errors?.length) {
        setErros(Object.fromEntries(erro.problem.errors.map((x) => [x.campo, x.mensagem])));
      } else {
        setMensagem({ ok: false, texto: t.perfil.erroSalvar });
      }
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form onSubmit={(e) => void salvar(e)} noValidate className="flex flex-col gap-4">
      {perfil.usuario !== null ? (
        <Field id="perfil-usuario" label={t.perfil.usuario} value={perfil.usuario} readOnly />
      ) : (
        <Field id="perfil-email" label={t.perfil.email} value={perfil.email ?? ""} readOnly />
      )}
      <Field
        id="perfil-nome"
        label={t.perfil.nomeExibicao}
        value={nome}
        onChange={(e) => {
          setNome(e.target.value);
          setMensagem((m) => (m?.ok ? null : m));
        }}
        error={erros.nome_exibicao}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor="perfil-bio" className="text-sm font-medium">
          {t.perfil.bio}
        </label>
        <textarea
          id="perfil-bio"
          rows={3}
          value={bio}
          onChange={(e) => {
            setBio(e.target.value);
            setMensagem((m) => (m?.ok ? null : m));
          }}
          aria-invalid={erros.bio ? true : undefined}
          aria-describedby={["perfil-bio-contador", erros.bio ? "perfil-bio-erro" : ""]
            .filter(Boolean)
            .join(" ")}
          className={cn(campoClass, "resize-y")}
        />
        <p id="perfil-bio-contador" className="text-xs text-slate-400">
          {bio.length}/160
        </p>
        {erros.bio && (
          <p id="perfil-bio-erro" className="text-sm text-red-300">
            {erros.bio}
          </p>
        )}
      </div>
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={salvando}>
          {salvando ? t.perfil.salvando : t.perfil.salvar}
        </Button>
        {mensagem && (
          <p
            role={mensagem.ok ? "status" : "alert"}
            className={mensagem.ok ? "text-sm text-slate-300" : "text-sm text-red-300"}
          >
            {mensagem.texto}
          </p>
        )}
      </div>
    </form>
  );
}
