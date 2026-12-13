import type { AdminSessionBug, AdminSessionDetail } from "@gamebug/shared";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { errorMessage } from "@/api/errors";
import { t } from "@/i18n/pt-BR";
import { adminFetch } from "../api";
import { formatOffset, formatRealBr } from "../format";

const th = "py-2 pr-4";
const td = "py-2 pr-4 align-top";

function Secao({ titulo, testid, children }: { titulo: string; testid?: string; children: ReactNode }) {
  return (
    <section data-testid={testid} className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-white">{titulo}</h2>
      {children}
    </section>
  );
}

function ListaDeBugs({ bugs }: { bugs: readonly AdminSessionBug[] }) {
  if (bugs.length === 0) return <p className="text-sm text-slate-400">{t.admin.nenhum}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {bugs.map((b) => (
        <li
          key={b.codigo}
          data-testid="admin-sessao-bug"
          className="rounded-md border border-slate-800 bg-slate-950 p-3 text-sm"
        >
          <p className="font-mono font-semibold text-white">{b.codigo}</p>
          <p className="text-slate-400">
            {b.area} · {b.tipo} · {b.severidade} · {t.admin.sessao.frontend}:{" "}
            {b.frontend ? t.admin.sim : t.admin.nao}
          </p>
          <p className="mt-1">{b.descricao}</p>
          <p className="text-slate-300">{b.sintoma}</p>
        </li>
      ))}
    </ul>
  );
}

/** Detalhe de uma sessão no admin (`/admin/sessoes/:id`): bugs, áreas, incidentes e eventos. */
export function SessionDetailPage() {
  const { id = "" } = useParams();
  const query = useQuery({
    queryKey: ["admin", "session", id],
    queryFn: () => adminFetch<AdminSessionDetail>(`/sessions/${encodeURIComponent(id)}`),
    retry: false,
  });
  const s = query.data;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <Link to="/admin/sessoes" className="text-sm text-violet-300 hover:underline">
          {t.admin.sessao.voltar}
        </Link>
        <h1 className="text-2xl font-bold text-white">
          {t.admin.sessao.titulo} <span className="font-mono text-slate-300">{id.slice(0, 8)}</span>
        </h1>
      </div>

      {query.isPending && (
        <p role="status" className="text-slate-400">
          {t.admin.carregandoDados}
        </p>
      )}
      {query.isError && (
        <p role="alert" className="text-sm text-red-300">
          {errorMessage(query.error)}
        </p>
      )}

      {s && (
        <>
          <Secao titulo={t.admin.sessao.resumo}>
            <dl
              data-testid="admin-sessao-resumo"
              className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm"
            >
              <dt className="text-slate-400">{t.admin.sessoes.colunas.id}</dt>
              <dd className="font-mono">{s.id}</dd>
              <dt className="text-slate-400">{t.admin.sessoes.colunas.usuario}</dt>
              <dd>{s.usuario}</dd>
              <dt className="text-slate-400">{t.admin.sessoes.colunas.inicio}</dt>
              <dd>{formatRealBr(s.inicio)}</dd>
              <dt className="text-slate-400">{t.admin.sessoes.colunas.ultimoAcesso}</dt>
              <dd>{formatRealBr(s.ultimo_acesso)}</dd>
              <dt className="text-slate-400">{t.admin.sessoes.colunas.seed}</dt>
              <dd>{s.seed ?? t.admin.vazio}</dd>
              <dt className="text-slate-400">{t.admin.sessoes.colunas.status}</dt>
              <dd>{s.status}</dd>
              <dt className="text-slate-400">{t.admin.sessoes.colunas.motivo}</dt>
              <dd>{s.motivo ?? t.admin.vazio}</dd>
            </dl>
            <p data-testid="admin-sessao-relogio" className="text-sm text-slate-300">
              {formatOffset(s.deslocamento_segundos)}
            </p>
          </Secao>

          <Secao titulo={t.admin.sessao.reproduzir}>
            <p
              data-testid="admin-sessao-reproduzir"
              className="rounded-md border border-slate-800 bg-slate-950 p-3 font-mono text-sm"
            >
              {s.reproduzir}
            </p>
          </Secao>

          <Secao titulo={t.admin.sessao.bugsAtivos}>
            <div data-testid="admin-sessao-bugs-exercitadas" className="flex flex-col gap-2">
              <h3 className="font-medium text-slate-200">{t.admin.sessao.exercitadas}</h3>
              <ListaDeBugs bugs={s.bugs_sessao.filter((b) => b.area_exercitada)} />
            </div>
            <div data-testid="admin-sessao-bugs-nao-tocadas" className="flex flex-col gap-2">
              <h3 className="font-medium text-slate-200">{t.admin.sessao.naoTocadas}</h3>
              <ListaDeBugs bugs={s.bugs_sessao.filter((b) => !b.area_exercitada)} />
            </div>
          </Secao>

          {s.bugs_conta.length > 0 && (
            <Secao titulo={t.admin.sessao.bugsConta} testid="admin-sessao-bugs-conta">
              <ListaDeBugs bugs={s.bugs_conta} />
            </Secao>
          )}

          <Secao titulo={t.admin.sessao.areas} testid="admin-sessao-areas">
            <p className="text-sm text-slate-400">{t.admin.sessao.notaAreas}</p>
            {s.areas.length === 0 ? (
              <p className="text-sm text-slate-400">{t.admin.nenhum}</p>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {s.areas.map((a) => (
                  <li key={a.area}>
                    <span className="font-medium">{a.area}</span>{" "}
                    <span className="text-slate-400">
                      ({t.admin.sessao.primeiraVez}: {formatRealBr(a.primeira_vez)})
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Secao>

          <Secao titulo={t.admin.sessao.incidentes} testid="admin-sessao-incidentes">
            {s.incidentes.length === 0 ? (
              <p className="text-sm text-slate-400">{t.admin.sessao.nenhumIncidente}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-800 text-slate-400">
                    <tr>
                      <th scope="col" className={th}>
                        {t.admin.sessao.colunas.tipo}
                      </th>
                      <th scope="col" className={th}>
                        {t.admin.sessao.colunas.origem}
                      </th>
                      <th scope="col" className={th}>
                        {t.admin.sessao.colunas.inicio}
                      </th>
                      <th scope="col" className={th}>
                        {t.admin.sessao.colunas.fim}
                      </th>
                      <th scope="col" className={th}>
                        {t.admin.sessao.colunas.status}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.incidentes.map((i, n) => (
                      <tr key={n} className="border-b border-slate-800">
                        <td className={td}>{i.tipo}</td>
                        <td className={td}>{i.origem}</td>
                        <td className={td}>{formatRealBr(i.inicio)}</td>
                        <td className={td}>{formatRealBr(i.fim)}</td>
                        <td className={td}>{i.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Secao>

          <Secao titulo={t.admin.sessao.eventos} testid="admin-sessao-eventos">
            {s.eventos.length === 0 ? (
              <p className="text-sm text-slate-400">{t.admin.sessao.nenhumEvento}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-800 text-slate-400">
                    <tr>
                      <th scope="col" className={th}>
                        {t.admin.sessao.colunas.tipo}
                      </th>
                      <th scope="col" className={th}>
                        {t.admin.sessao.colunas.hora}
                      </th>
                      <th scope="col" className={th}>
                        {t.admin.sessao.colunas.relogio}
                      </th>
                      <th scope="col" className={th}>
                        {t.admin.sessao.colunas.dados}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.eventos.map((e, n) => (
                      <tr key={n} className="border-b border-slate-800">
                        <td className={td}>{e.tipo}</td>
                        <td className={td}>{formatRealBr(e.real_em)}</td>
                        <td className={td}>
                          {t.admin.sessao.relogioSessao(formatRealBr(e.relogio_sessao_em))}
                        </td>
                        <td className={`${td} font-mono text-xs`}>
                          {Object.keys(e.dados).length > 0 ? JSON.stringify(e.dados) : t.admin.vazio}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Secao>
        </>
      )}
    </div>
  );
}
