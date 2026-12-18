import { type AdminBug, type AdminBugs, type AdminCustomPack, adminPackCreateSchema } from "@gamebug/shared";
import { useQuery } from "@tanstack/react-query";
import { type FormEvent, useMemo, useState } from "react";
import { errorMessage } from "@/api/errors";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/Field";
import { t } from "@/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { adminFetch, adminPost, adminPut } from "../api";

/** Sem diferenciar maiúsculas nem acentos. */
function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Bugs sorteáveis agrupados por área (áreas e códigos em ordem). */
function porArea(bugs: readonly AdminBug[]): [string, AdminBug[]][] {
  const grupos = new Map<string, AdminBug[]>();
  for (const b of [...bugs].sort((a, b) => a.codigo.localeCompare(b.codigo))) {
    grupos.set(b.area, [...(grupos.get(b.area) ?? []), b]);
  }
  return [...grupos.entries()].sort(([a], [b]) => a.localeCompare(b));
}

interface PackFormProps {
  /** O pacote próprio em edição; sem ele, cria um pacote novo. */
  readonly pacote?: AdminCustomPack;
  readonly onSalvo: () => void;
  readonly onCancelar: () => void;
}

/**
 * Formulário de pacote próprio: nome (fixo na edição), busca por código e sintoma e as caixas dos bugs
 * sorteáveis (escopo sessão) por área. Cria com `POST /packs` ou edita com `PUT /packs/:nome`.
 */
export function PackForm({ pacote, onSalvo, onCancelar }: PackFormProps) {
  const query = useQuery({
    queryKey: ["admin", "bugs"],
    queryFn: () => adminFetch<AdminBugs>("/bugs"),
    retry: false,
  });
  const [nome, setNome] = useState(pacote?.nome ?? "");
  const [busca, setBusca] = useState("");
  const [selecionados, setSelecionados] = useState<ReadonlySet<string>>(() => new Set(pacote?.bugs ?? []));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const sorteaveis = useMemo(
    () => (query.data?.itens ?? []).filter((b) => b.escopo === "sessao"),
    [query.data],
  );
  // A busca filtra só as caixas desmarcadas: uma marcada nunca some da tela sem a pessoa ver.
  const grupos = useMemo(() => {
    const termo = normalizar(busca.trim());
    const visiveis = sorteaveis.filter(
      (b) =>
        termo === "" || selecionados.has(b.codigo) || normalizar(`${b.codigo} ${b.sintoma}`).includes(termo),
    );
    return porArea(visiveis);
  }, [sorteaveis, busca, selecionados]);

  const alternar = (codigo: string) =>
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(codigo)) novo.delete(codigo);
      else novo.add(codigo);
      return novo;
    });

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    const validacao = adminPackCreateSchema.safeParse({ nome, bugs: [...selecionados].sort() });
    if (!validacao.success) {
      setErro(validacao.error.issues[0]?.message ?? t.erroGenerico);
      return;
    }
    const { bugs } = validacao.data;
    setSalvando(true);
    try {
      if (pacote) await adminPut(`/packs/${encodeURIComponent(pacote.nome)}`, { bugs });
      else await adminPost("/packs", validacao.data);
      onSalvo();
    } catch (falha) {
      setErro(errorMessage(falha));
      setSalvando(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void salvar(e)}
      aria-labelledby="admin-pacote-form-titulo"
      className="flex flex-col gap-4 rounded-md border border-slate-800 p-4"
    >
      <h2 id="admin-pacote-form-titulo" className="text-lg font-semibold text-white">
        {pacote ? t.admin.pacotes.editarTitulo(pacote.nome) : t.admin.pacotes.novo}
      </h2>

      <div className="flex flex-wrap items-start gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="admin-pacote-nome" className="text-sm font-medium">
            {t.admin.pacotes.nome}
          </label>
          <input
            id="admin-pacote-nome"
            data-testid="admin-pacote-nome"
            autoComplete="off"
            className={cn(
              inputClass,
              "read-only:cursor-default read-only:border-slate-800 read-only:text-slate-400",
            )}
            value={nome}
            readOnly={pacote !== undefined}
            aria-describedby={pacote ? "admin-pacote-nome-dica" : undefined}
            onChange={(e) => setNome(e.target.value)}
          />
          {pacote && (
            <p id="admin-pacote-nome-dica" className="text-xs text-slate-400">
              {t.admin.pacotes.nomeFixoDica}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="admin-pacote-busca" className="text-sm font-medium">
            {t.admin.pacotes.busca}
          </label>
          <input
            id="admin-pacote-busca"
            data-testid="admin-pacote-busca"
            type="search"
            autoComplete="off"
            aria-describedby="admin-pacote-busca-dica"
            className={inputClass}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          <p id="admin-pacote-busca-dica" className="text-xs text-slate-400">
            {t.admin.pacotes.buscaDica}
          </p>
        </div>
      </div>

      <p aria-live="polite" className="text-sm text-slate-300">
        {t.admin.pacotes.selecionados(selecionados.size)}
      </p>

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
      {query.data && grupos.length === 0 && (
        <p className="text-sm text-slate-400">{t.admin.pacotes.nenhumBug}</p>
      )}

      <div className="flex max-h-[28rem] flex-col gap-4 overflow-y-auto">
        {grupos.map(([area, bugs]) => (
          <fieldset key={area} className="flex flex-col gap-2">
            <legend className="mb-1 font-medium text-slate-200">{area}</legend>
            {bugs.map((b) => (
              <label key={b.codigo} className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  data-testid="admin-pacote-bug"
                  value={b.codigo}
                  className="mt-1"
                  checked={selecionados.has(b.codigo)}
                  onChange={() => alternar(b.codigo)}
                />
                <span>
                  <span className="font-mono text-white">{b.codigo}</span>{" "}
                  <span className="text-slate-300">— {b.sintoma}</span>
                </span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>

      {erro && (
        <p role="alert" data-testid="admin-pacote-erro" className="text-sm text-red-300">
          {erro}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" data-testid="admin-pacote-salvar" disabled={salvando}>
          {salvando ? t.admin.pacotes.salvando : t.admin.pacotes.salvar}
        </Button>
        <Button type="button" variant="outline" data-testid="admin-pacote-cancelar" onClick={onCancelar}>
          {t.admin.pacotes.cancelar}
        </Button>
      </div>
    </form>
  );
}
