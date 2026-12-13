import type { AdminSchema } from "@gamebug/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { errorMessage } from "@/api/errors";
import { t } from "@/i18n/pt-BR";
import { adminFetch } from "../api";

const th = "py-2 pr-4";
const td = "py-2 pr-4 align-top";
const col = t.admin.banco.colunas;

type Tabela = AdminSchema["tabelas"][number];

/** Uma tabela do banco: o botão (recolhido no começo) abre a descrição e as colunas. */
function TabelaRecolhivel({ tabela }: { tabela: Tabela }) {
  const [aberta, setAberta] = useState(false);
  const painel = `admin-banco-${tabela.nome}`;
  return (
    <li data-testid="admin-banco-tabela" className="rounded-md border border-slate-800">
      <button
        type="button"
        aria-expanded={aberta}
        aria-controls={painel}
        onClick={() => setAberta((a) => !a)}
        className="w-full px-3 py-2 text-left font-mono text-sm text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-400"
      >
        {tabela.nome}
      </button>
      {aberta && (
        <div id={painel} className="flex flex-col gap-3 border-t border-slate-800 p-3">
          {tabela.descricao && <p className="text-sm text-slate-300">{tabela.descricao}</p>}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  {[col.nome, col.tipo, col.nulo, col.padrao, col.descricao].map((c) => (
                    <th key={c} scope="col" className={th}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tabela.colunas.map((c) => (
                  <tr key={c.nome} className="border-b border-slate-800">
                    <td className={`${td} font-mono`}>{c.nome}</td>
                    <td className={`${td} font-mono`}>{c.tipo}</td>
                    <td className={td}>{c.nulo ? t.admin.sim : t.admin.nao}</td>
                    <td className={`${td} font-mono`}>{c.padrao ?? t.admin.vazio}</td>
                    <td className={td}>{c.descricao ?? t.admin.vazio}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </li>
  );
}

/** Esquema do banco (`/admin/banco`): tabelas recolhíveis, como conectar e consultas de exemplo. */
export function SchemaPage() {
  const query = useQuery({
    queryKey: ["admin", "schema"],
    queryFn: () => adminFetch<AdminSchema>("/schema"),
    retry: false,
  });
  const dados = query.data;

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-bold text-white">{t.admin.banco.titulo}</h1>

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

      {dados && (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold text-white">{t.admin.banco.tabelas}</h2>
            <ul className="flex flex-col gap-2">
              {dados.tabelas.map((tabela) => (
                <TabelaRecolhivel key={tabela.nome} tabela={tabela} />
              ))}
            </ul>
          </section>

          <section data-testid="admin-banco-conexao" className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold text-white">{t.admin.banco.conexao}</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-slate-400">{t.admin.banco.host}</dt>
              <dd className="font-mono">{dados.conexao.host}</dd>
              <dt className="text-slate-400">{t.admin.banco.porta}</dt>
              <dd className="font-mono">{dados.conexao.porta}</dd>
              <dt className="text-slate-400">{t.admin.banco.banco}</dt>
              <dd className="font-mono">{dados.conexao.banco}</dd>
            </dl>
            <p className="text-sm text-slate-400">{t.admin.banco.comando}</p>
            <pre className="overflow-x-auto rounded-md border border-slate-800 bg-slate-950 p-3 text-sm">
              {dados.conexao.comando}
            </pre>
          </section>

          <section data-testid="admin-banco-exemplos" className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold text-white">{t.admin.banco.exemplos}</h2>
            {dados.exemplos.map((ex) => (
              <div key={ex.titulo} className="flex flex-col gap-1">
                <h3 className="text-sm font-medium text-slate-200">{ex.titulo}</h3>
                <pre className="overflow-x-auto rounded-md border border-slate-800 bg-slate-950 p-3 text-sm">
                  {ex.sql}
                </pre>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
