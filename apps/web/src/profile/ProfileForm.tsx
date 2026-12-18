import type { Profile } from "@gamebug/shared";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { ApiError, NetworkError } from "@/api/client";
import { Field } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { RetryButton } from "@/incidents/RetryButton";
import { useRetry } from "@/incidents/useRetry";
import { t } from "@/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { updateProfile, useAfterProfileChange } from "./api";

const campoClass =
  "w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-violet-400 focus:outline-none";

/** Dados do perfil: usuário/e-mail (só leitura), nome de exibição e bio. O servidor valida. */
export function ProfileForm({
  perfil,
  limparAviso = 0,
  aoIniciar,
}: {
  readonly perfil: Profile;
  /** Muda quando outra ação da tela (a foto) começa: o aviso de sucesso antigo sai. */
  readonly limparAviso?: number;
  /** Chamado quando um salvamento começa (a página limpa o erro antigo da foto). */
  readonly aoIniciar?: () => void;
}) {
  const afterChange = useAfterProfileChange();
  const [nome, setNome] = useState(perfil.nome_exibicao);
  const [bio, setBio] = useState(perfil.bio);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [mensagem, setMensagem] = useState<{ ok: boolean; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const retry = useRetry();
  // "Tentar de novo" envia o que está nos campos na hora do clique, e não o que estava na falha.
  const campos = useRef({ nome_exibicao: nome, bio });
  campos.current = { nome_exibicao: nome, bio };

  // "Perfil atualizado." é um aviso passageiro: sai quando outra ação começa ou quando um campo é editado.
  useEffect(() => {
    setMensagem((m) => (m?.ok ? null : m));
  }, [limparAviso]);

  const salvar = (e: FormEvent) => {
    e.preventDefault();
    void gravar({ nome_exibicao: nome, bio });
  };

  // Gravar o mesmo nome e a mesma bio de novo não muda nada: "Tentar de novo" pode repetir mesmo
  // depois de reler.
  const gravar = async (dados: { nome_exibicao: string; bio: string }): Promise<void> => {
    setSalvando(true);
    setErros({});
    setMensagem(null);
    retry.limpar();
    aoIniciar?.();
    try {
      await updateProfile(dados);
      await afterChange();
      setMensagem({ ok: true, texto: t.perfil.atualizado });
    } catch (erro) {
      if (erro instanceof ApiError && erro.status === 422 && erro.problem.errors?.length) {
        setErros(Object.fromEntries(erro.problem.errors.map((x) => [x.campo, x.mensagem])));
      } else {
        setMensagem({
          ok: false,
          texto: erro instanceof NetworkError ? t.conexao.semResposta : t.perfil.erroSalvar,
        });
        retry.falhou(erro, () => gravar(campos.current));
      }
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form onSubmit={salvar} noValidate className="flex flex-col gap-4">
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
          {/* Como o servidor: sem os espaços das pontas, em unidades UTF-16. */}
          {bio.trim().length}/160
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
        {mensagem && !mensagem.ok && <RetryButton retry={retry} disabled={salvando} />}
      </div>
    </form>
  );
}
