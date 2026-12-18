import type { AdminSessionPage, AdminUsers } from "@gamebug/shared";
import { useQuery } from "@tanstack/react-query";
import { type FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { errorMessage } from "@/api/errors";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/Field";
import { t } from "@/i18n/pt-BR";
import { adminFetch } from "../api";
import { formatRealBr } from "../format";

const FILTROS = ["usuario", "seed", "de", "ate"] as const;
type Filtro = (typeof FILTROS)[number];
type Filtros = Record<Filtro, string>;

const ROTULOS: Record<Filtro, string> = {
  usuario: t.admin.sessoes.usuario,
  seed: t.admin.sessoes.seed,
  de: t.admin.sessoes.de,
  ate: t.admin.sessoes.ate,
};

const USUARIOS_ID = "admin-sessoes-usuarios";

function filtrosDaUrl(params: URLSearchParams): Filtros {
  return {
    usuario: params.get("usuario") ?? "",
    seed: params.get("seed") ?? "",
    de: params.get("de") ?? "",
    ate: params.get("ate") ?? "",
  };
}

/** Os filtros preenchidos e a página, nessa ordem. Filtros vazios ficam de fora (a API recusa `?usuario=`). */
function paramsDe(filtros: Filtros, pagina: string): URLSearchParams {
  const params = new URLSearchParams();
  for (const f of FILTROS) {
    const valor = filtros[f].trim();
    if (valor !== "") params.set(f, valor);
  }
  params.set("pagina", pagina);
  return params;
}

/** Lista de sessões do admin (`/admin/sessoes`): filtros na URL, 20 por página, mais novas primeiro. */
export function SessionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const daUrl = filtrosDaUrl(searchParams);
  const pagina = searchParams.get("pagina") || "1";
  const consulta = paramsDe(daUrl, pagina).toString();
  const [form, setForm] = useState<Filtros>(daUrl);

  // Voltar, avançar ou "Limpar" mudam a URL: o formulário acompanha.
  const chaveUrl = searchParams.toString();
  useEffect(() => setForm(filtrosDaUrl(new URLSearchParams(chaveUrl))), [chaveUrl]);

  const sessoes = useQuery({
    queryKey: ["admin", "sessions", consulta],
    queryFn: () => adminFetch<AdminSessionPage>(`/sessions?${consulta}`),
    retry: false,
  });
  const usuarios = useQuery({
    queryKey: ["admin", "users"],
    queryFn: () => adminFetch<AdminUsers>("/users"),
    retry: false,
  });
  const opcoes = usuarios.data
    ? [...usuarios.data.fixos.map((u) => u.usuario), ...usuarios.data.proprios.map((u) => u.usuario)]
    : [];

  const filtrar = (e: FormEvent) => {
    e.preventDefault();
    setSearchParams(paramsDe(form, "1"));
  };
  const irPara = (n: number) => setSearchParams(paramsDe(daUrl, String(n)));

  const dados = sessoes.data;
  const paginas = dados ? Math.max(1, Math.ceil(dados.total / dados.por_pagina)) : 1;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-white">{t.admin.sessoes.titulo}</h1>

      <form onSubmit={filtrar} className="flex flex-wrap items-end gap-3">
        {FILTROS.map((f) => (
          <div key={f} className="flex flex-col gap-1">
            <label htmlFor={`admin-sessoes-filtro-${f}`} className="text-sm font-medium">
              {ROTULOS[f]}
            </label>
            <input
              id={`admin-sessoes-filtro-${f}`}
              data-testid={`admin-sessoes-filtro-${f}`}
              type={f === "de" || f === "ate" ? "date" : "text"}
              list={f === "usuario" ? USUARIOS_ID : undefined}
              autoComplete="off"
              className={inputClass}
              value={form[f]}
              onChange={(e) => setForm((v) => ({ ...v, [f]: e.target.value }))}
            />
          </div>
        ))}
        <datalist id={USUARIOS_ID}>
          {opcoes.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <Button type="submit" data-testid="admin-sessoes-filtrar">
          {t.admin.sessoes.filtrar}
        </Button>
        <Button
          type="button"
          variant="ghost"
          data-testid="admin-sessoes-limpar"
          onClick={() => setSearchParams(new URLSearchParams())}
        >
          {t.admin.sessoes.limpar}
        </Button>
      </form>

      {sessoes.isPending && (
        <p role="status" className="text-slate-400">
          {t.admin.carregandoDados}
        </p>
      )}
      {sessoes.isError && (
        <p role="alert" className="text-sm text-red-300">
          {errorMessage(sessoes.error)}
        </p>
      )}

      {dados && (
        <>
          <div className="overflow-x-auto">
            <table data-testid="admin-sessoes-tabela" className="w-full text-left text-sm">
              <caption className="sr-only">{t.admin.sessoes.tabela}</caption>
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  {Object.values(t.admin.sessoes.colunas).map((c) => (
                    <th key={c} scope="col" className="py-2 pr-4">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dados.itens.map((s) => (
                  <tr
                    key={s.id}
                    data-testid="admin-sessao-linha"
                    className="cursor-pointer border-b border-slate-800 hover:bg-slate-800/60"
                    onClick={() => void navigate(`/admin/sessoes/${s.id}`)}
                  >
                    <td className="py-2 pr-4 font-mono">
                      <Link
                        to={`/admin/sessoes/${s.id}`}
                        className="text-violet-300 hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {s.id.slice(0, 8)}
                      </Link>
                    </td>
                    <td className="py-2 pr-4">{s.usuario}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">{formatRealBr(s.inicio)}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">{formatRealBr(s.ultimo_acesso)}</td>
                    <td className="py-2 pr-4">{s.seed ?? t.admin.vazio}</td>
                    <td className="py-2 pr-4">{s.bugs}</td>
                    <td className="py-2 pr-4">{s.status}</td>
                    <td className="py-2 pr-4">{s.motivo ?? t.admin.vazio}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {dados.itens.length === 0 && <p className="text-slate-400">{t.admin.sessoes.nenhuma}</p>}

          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              data-testid="admin-sessoes-anterior"
              disabled={dados.pagina <= 1}
              onClick={() => irPara(dados.pagina - 1)}
            >
              {t.admin.sessoes.anterior}
            </Button>
            <p data-testid="admin-sessoes-pagina" className="text-sm text-slate-300">
              {t.admin.sessoes.pagina(dados.pagina, paginas)}
            </p>
            <Button
              type="button"
              variant="ghost"
              data-testid="admin-sessoes-proxima"
              disabled={dados.pagina >= paginas}
              onClick={() => irPara(dados.pagina + 1)}
            >
              {t.admin.sessoes.proxima}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
