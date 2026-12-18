import type { InboxMessage } from "@gamebug/shared";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ApiError, apiFetch, apiPost, NetworkError } from "@/api/client";
import { t } from "@/i18n/pt-BR";
import { formatDateTimeSeconds } from "@/lib/dates";

/**
 * Uma mensagem da caixa simulada. O corpo é mostrado como texto (nunca como HTML do servidor),
 * e os links da mensagem ficam clicáveis. Abrir marca como lida.
 */
export function InboxMessagePage() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const to = params.get("to");
  const [msg, setMsg] = useState<InboxMessage | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let ativo = true;
    apiFetch<InboxMessage>(`/inbox/${encodeURIComponent(id)}`)
      .then(async (m) => {
        if (!ativo) return;
        setMsg(m);
        if (!m.lido) await apiPost(`/inbox/${encodeURIComponent(id)}/read`).catch(() => undefined);
      })
      .catch(
        (e: unknown) =>
          ativo &&
          setErro(
            e instanceof NetworkError
              ? t.conexao.semResposta
              : e instanceof ApiError && e.status >= 500
                ? t.erroGenerico
                : t.inbox.naoEncontrado,
          ),
      );
    return () => {
      ativo = false;
    };
  }, [id]);

  const voltar = (
    <Link
      to={to ? `/inbox?to=${encodeURIComponent(to)}` : "/inbox"}
      className="text-sm text-violet-300 hover:underline"
    >
      {t.inbox.voltar}
    </Link>
  );

  if (erro) {
    return (
      <div className="flex flex-col gap-4">
        <p role="alert" className="text-red-300">
          {erro}
        </p>
        {voltar}
      </div>
    );
  }
  if (!msg) return <p className="text-slate-400">{t.inbox.carregando}</p>;

  return (
    <article className="flex max-w-2xl flex-col gap-4">
      {voltar}
      <h1 className="text-2xl font-bold text-white">{msg.assunto}</h1>
      <dl className="grid grid-cols-[6rem_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-slate-400">{t.inbox.de}</dt>
        <dd>{t.inbox.remetente}</dd>
        <dt className="text-slate-400">{t.inbox.para}</dt>
        <dd>{msg.para}</dd>
        <dt className="text-slate-400">{t.inbox.recebido}</dt>
        <dd>{formatDateTimeSeconds(msg.enviado_em)}</dd>
      </dl>
      {msg.codigo && (
        <p className="text-sm">
          {t.inbox.codigo}:{" "}
          <strong className="font-mono text-lg tracking-widest text-violet-200">{msg.codigo}</strong>
        </p>
      )}
      <p className="whitespace-pre-wrap rounded-md border border-slate-800 bg-slate-950/60 p-4 text-sm text-slate-200">
        {msg.corpo_texto}
      </p>
      {msg.links.length > 0 && (
        <section aria-labelledby="links-email">
          <h2 id="links-email" className="mb-1 text-sm font-semibold text-slate-300">
            {t.inbox.links}
          </h2>
          <ul className="list-disc pl-5 text-sm">
            {msg.links.map((l) => (
              <li key={l}>
                <a href={l} className="break-all text-violet-300 hover:underline">
                  {l}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
