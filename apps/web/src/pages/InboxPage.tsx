import type { InboxMessage } from "@gamebug/shared";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ApiError, apiFetch, NetworkError } from "@/api/client";
import { Field } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { formatDateTimeSeconds as data } from "@/lib/dates";

/** Caixa de e-mail simulada: lista os e-mails de um destinatário. */
export function InboxPage() {
  const [params, setParams] = useSearchParams();
  const to = params.get("to") ?? "";
  const [destinatario, setDestinatario] = useState(to);
  const [mensagens, setMensagens] = useState<InboxMessage[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    setDestinatario(to);
    if (!to) {
      setMensagens(null);
      return;
    }
    let ativo = true;
    setErro(null);
    apiFetch<InboxMessage[]>(`/inbox?to=${encodeURIComponent(to)}`)
      .then((lista) => ativo && setMensagens(lista))
      .catch((e: unknown) => {
        if (!ativo) return;
        setMensagens(null);
        setErro(
          e instanceof ApiError && e.status === 422
            ? t.inbox.emailInvalido
            : e instanceof NetworkError
              ? t.conexao.semResposta
              : t.erroGenerico,
        );
      });
    return () => {
      ativo = false;
    };
  }, [to]);

  const doQuery = `?to=${encodeURIComponent(to)}`;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-white">{t.inbox.titulo}</h1>
        <p className="mt-1 text-sm text-slate-400">{t.inbox.aviso}</p>
      </div>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setParams({ to: destinatario.trim() });
        }}
        className="flex max-w-xl items-end gap-3"
      >
        <div className="flex-1">
          <Field
            id="inbox-destinatario"
            label={t.inbox.destinatario}
            type="email"
            value={destinatario}
            onChange={(e) => setDestinatario(e.target.value)}
          />
        </div>
        <Button type="submit">{t.inbox.ver}</Button>
      </form>

      {erro && (
        <p role="alert" className="text-sm text-red-300">
          {erro}
        </p>
      )}
      {mensagens && mensagens.length === 0 && <p className="text-slate-400">{t.inbox.vazio}</p>}
      {mensagens && mensagens.length > 0 && (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th scope="col" className="py-2 pr-4">
                {t.inbox.de}
              </th>
              <th scope="col" className="py-2 pr-4">
                {t.inbox.assunto}
              </th>
              <th scope="col" className="py-2 pr-4">
                {t.inbox.recebido}
              </th>
              <th scope="col" className="py-2">
                {t.inbox.situacao}
              </th>
            </tr>
          </thead>
          <tbody>
            {mensagens.map((m) => (
              <tr key={m.id} className="border-b border-slate-800/60">
                <td className="py-2 pr-4 text-slate-300">{t.inbox.remetente}</td>
                <td className={m.lido ? "py-2 pr-4" : "py-2 pr-4 font-semibold text-white"}>
                  <Link to={`/inbox/${m.id}${doQuery}`} className="hover:underline">
                    {m.assunto}
                  </Link>
                </td>
                <td className="py-2 pr-4 text-slate-300">{data(m.enviado_em)}</td>
                <td className="py-2 text-slate-300">{m.lido ? t.inbox.lido : t.inbox.naoLido}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
