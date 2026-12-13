import type { AdminBug, AdminBugs } from "@gamebug/shared";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { errorMessage } from "@/api/errors";
import { inputClass } from "@/components/Field";
import { t } from "@/i18n/pt-BR";
import { adminFetch } from "../api";
import { ChaosPreview } from "./ChaosPreview";

const th = "py-2 pr-4";
const td = "py-2 pr-4 align-top";

type Frontend = "" | "sim" | "nao";
interface Filtros {
  area: string;
  tipo: string;
  severidade: string;
  frontend: Frontend;
  texto: string;
}

const SEM_FILTRO: Filtros = { area: "", tipo: "", severidade: "", frontend: "", texto: "" };

/** Sem diferenciar maiúsculas nem acentos. */
function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function distintos(bugs: readonly AdminBug[], campo: "area" | "tipo" | "severidade"): string[] {
  return [...new Set(bugs.map((b) => b[campo]))].sort();
}

function passa(b: AdminBug, f: Filtros): boolean {
  if (f.area && b.area !== f.area) return false;
  if (f.tipo && b.tipo !== f.tipo) return false;
  if (f.severidade && b.severidade !== f.severidade) return false;
  if (f.frontend && b.frontend !== (f.frontend === "sim")) return false;
  const busca = normalizar(f.texto.trim());
  return busca === "" || normalizar(`${b.codigo} ${b.descricao} ${b.sintoma}`).includes(busca);
}

const selectClass = `${inputClass} w-auto`;

/** Catálogo de bugs do admin (`/admin/bugs`), as seeds conhecidas e a prévia do chaos_user. */
export function BugsPage() {
  const query = useQuery({
    queryKey: ["admin", "bugs"],
    queryFn: () => adminFetch<AdminBugs>("/bugs"),
    retry: false,
  });
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTRO);
  const dados = query.data;
  const itens = useMemo(() => dados?.itens ?? [], [dados]);
  const filtrados = useMemo(() => itens.filter((b) => passa(b, filtros)), [itens, filtros]);
  const muda = (campo: keyof Filtros, valor: string) => setFiltros((f) => ({ ...f, [campo]: valor }));

  const selects = [
    { campo: "area", rotulo: t.admin.bugs.area, todos: t.admin.bugs.todas },
    { campo: "tipo", rotulo: t.admin.bugs.tipo, todos: t.admin.bugs.todos },
    { campo: "severidade", rotulo: t.admin.bugs.severidade, todos: t.admin.bugs.todas },
  ] as const;

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-bold text-white">{t.admin.bugs.titulo}</h1>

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
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-3">
            {selects.map(({ campo, rotulo, todos }) => (
              <div key={campo} className="flex flex-col gap-1">
                <label htmlFor={`admin-bugs-filtro-${campo}`} className="text-sm font-medium">
                  {rotulo}
                </label>
                <select
                  id={`admin-bugs-filtro-${campo}`}
                  data-testid={`admin-bugs-filtro-${campo}`}
                  className={selectClass}
                  value={filtros[campo]}
                  onChange={(e) => muda(campo, e.target.value)}
                >
                  <option value="">{todos}</option>
                  {distintos(itens, campo).map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            ))}
            <div className="flex flex-col gap-1">
              <label htmlFor="admin-bugs-filtro-frontend" className="text-sm font-medium">
                {t.admin.bugs.frontend}
              </label>
              <select
                id="admin-bugs-filtro-frontend"
                data-testid="admin-bugs-filtro-frontend"
                className={selectClass}
                value={filtros.frontend}
                onChange={(e) => muda("frontend", e.target.value)}
              >
                <option value="">{t.admin.bugs.todos}</option>
                <option value="sim">{t.admin.bugs.simOpcao}</option>
                <option value="nao">{t.admin.bugs.naoOpcao}</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="admin-bugs-filtro-texto" className="text-sm font-medium">
                {t.admin.bugs.texto}
              </label>
              <input
                id="admin-bugs-filtro-texto"
                data-testid="admin-bugs-filtro-texto"
                type="search"
                autoComplete="off"
                className={inputClass}
                value={filtros.texto}
                onChange={(e) => muda("texto", e.target.value)}
              />
            </div>
          </div>

          <p data-testid="admin-bugs-contador" aria-live="polite" className="text-sm text-slate-300">
            {t.admin.bugs.contador(filtrados.length, dados.total, dados.sorteaveis)}
          </p>

          <div className="overflow-x-auto">
            <table data-testid="admin-bugs-tabela" className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  {Object.values(t.admin.bugs.colunas).map((c) => (
                    <th key={c} scope="col" className={th}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtrados.map((b) => (
                  <tr key={b.codigo} data-testid="admin-bug-linha" className="border-b border-slate-800">
                    <td className={`${td} font-mono`}>{b.codigo}</td>
                    <td className={td}>{b.area}</td>
                    <td className={td}>{b.tipo}</td>
                    <td className={td}>{b.severidade}</td>
                    <td className={td}>{b.descricao}</td>
                    <td className={td}>{b.sintoma}</td>
                    <td className={td}>{b.frontend ? t.admin.sim : t.admin.nao}</td>
                    <td className={td}>{b.escopo}</td>
                    <td className={td}>{b.pacotes.length > 0 ? b.pacotes.join(", ") : t.admin.vazio}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {dados && (
        <section data-testid="admin-seeds-conhecidas" className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-white">{t.admin.bugs.seeds}</h2>
          <p className="text-sm text-slate-400">{t.admin.bugs.seedsDica}</p>
          {!dados.seeds_conhecidas.valem && (
            <p className="text-sm text-amber-300">
              {t.admin.bugs.seedsNaoValem(dados.seeds_conhecidas.chaos_bug_count)}
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th scope="col" className={th}>
                    {t.admin.bugs.colunaBug}
                  </th>
                  <th scope="col" className={th}>
                    {t.admin.bugs.colunaSeed}
                  </th>
                </tr>
              </thead>
              <tbody>
                {dados.seeds_conhecidas.itens.map((s) => (
                  <tr key={s.codigo} className="border-b border-slate-800">
                    <td className={`${td} font-mono`}>{s.codigo}</td>
                    <td className={`${td} font-mono`}>{s.seed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ChaosPreview />
    </div>
  );
}
