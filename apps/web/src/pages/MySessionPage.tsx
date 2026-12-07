import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { apiPost } from "@/api/client";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { RAIZES } from "@/commerce/useCart";
import { t } from "@/i18n/pt-BR";

const data = (iso: string) => new Date(iso).toLocaleString("pt-BR");

/** Dados da sessão atual e o reset dos dados de teste. */
export function MySessionPage() {
  const { me } = useAuth();
  const client = useQueryClient();
  const [mensagem, setMensagem] = useState<string | null>(null);
  if (!me) return null;

  const resetar = async () => {
    setMensagem(null);
    try {
      await apiPost("/test/reset");
      // O reset zera compras, lista, perfil e histórico no servidor: o que o cache guarda deixa de valer.
      client.removeQueries({ predicate: (q) => RAIZES.includes(q.queryKey[0]) });
      setMensagem(t.sessao.resetado);
    } catch {
      setMensagem(t.sessao.erroReset);
    }
  };

  const linhas: [string, string][] = [
    [
      t.sessao.usuario,
      me.usuario.nome === me.usuario.login ? me.usuario.login : `${me.usuario.nome} (${me.usuario.login})`,
    ],
    [t.sessao.tipo, me.usuario.tipo === "conta" ? t.sessao.conta : t.sessao.preCadastrado],
    [t.sessao.id, me.sessao.id],
    [t.sessao.inicio, data(me.sessao.inicio)],
    [t.sessao.expira, data(me.sessao.expira_em)],
    [t.sessao.agora, data(me.sessao.agora)],
    [t.sessao.seed, me.sessao.seed ?? t.sessao.semSeed],
  ];

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-bold text-white">{t.sessao.titulo}</h1>
      <dl className="grid grid-cols-[10rem_1fr] gap-x-4 gap-y-2 text-sm">
        {linhas.map(([rotulo, valor]) => (
          <div key={rotulo} className="contents">
            <dt className="text-slate-400">{rotulo}</dt>
            <dd className="break-all text-slate-100">{valor}</dd>
          </div>
        ))}
      </dl>
      <div className="flex items-center gap-4">
        <Button type="button" onClick={() => void resetar()}>
          {t.sessao.resetar}
        </Button>
        {mensagem && (
          <p role="status" className="text-sm text-slate-300">
            {mensagem}
          </p>
        )}
      </div>
    </div>
  );
}
