import type { AdminCustomPack, AdminPacks } from "@gamebug/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { errorMessage } from "@/api/errors";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { adminDelete, adminFetch } from "../api";
import { ConfirmInline } from "../ConfirmInline";
import { formatRealBr } from "../format";
import { useFocoAposExcluir } from "../useFocoAposExcluir";
import { PackForm } from "./PackForm";

const th = "py-2 pr-4";
const td = "py-2 pr-4 align-top";

/** Quantidade de bugs com a lista recolhível. */
function ListaRecolhivel({ bugs }: { bugs: readonly string[] }) {
  return (
    <details>
      <summary className="cursor-pointer">
        {bugs.length} · {t.admin.pacotes.verBugs}
      </summary>
      <ul className="mt-1 font-mono text-xs text-slate-300">
        {bugs.map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>
    </details>
  );
}

type Formulario = { modo: "novo" } | { modo: "editar"; pacote: AdminCustomPack } | null;

/** Pacotes do admin (`/admin/pacotes`): os fixos (só leitura) e os próprios (criar, editar, excluir). */
export function PacksPage() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["admin", "packs"],
    queryFn: () => adminFetch<AdminPacks>("/packs"),
    retry: false,
  });
  const [formulario, setFormulario] = useState<Formulario>(null);
  const [excluindo, setExcluindo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const dados = query.data;
  const titulo = useFocoAposExcluir(excluindo);

  // O catálogo também mostra os pacotes de cada bug.
  const reler = () => {
    void client.invalidateQueries({ queryKey: ["admin", "packs"] });
    void client.invalidateQueries({ queryKey: ["admin", "bugs"] });
  };

  const abrirFormulario = (f: Exclude<Formulario, null>) => {
    setErro(null);
    setExcluindo(null);
    setFormulario(f);
  };

  const excluir = async (nome: string) => {
    setOcupado(true);
    setErro(null);
    try {
      await adminDelete(`/packs/${encodeURIComponent(nome)}`);
      setExcluindo(null);
      reler();
    } catch (falha) {
      setExcluindo(null);
      setErro(errorMessage(falha));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 ref={titulo} tabIndex={-1} className="text-2xl font-bold text-white">
          {t.admin.pacotes.titulo}
        </h1>
        {formulario === null && (
          <Button
            type="button"
            data-testid="admin-pacote-novo"
            onClick={() => abrirFormulario({ modo: "novo" })}
          >
            {t.admin.pacotes.novo}
          </Button>
        )}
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

      {formulario !== null && (
        <PackForm
          key={formulario.modo === "editar" ? formulario.pacote.nome : ""}
          {...(formulario.modo === "editar" ? { pacote: formulario.pacote } : {})}
          onSalvo={() => {
            setFormulario(null);
            reler();
          }}
          onCancelar={() => setFormulario(null)}
        />
      )}

      {erro && (
        <p role="alert" data-testid="admin-pacote-erro" className="text-sm text-red-300">
          {erro}
        </p>
      )}

      {dados && (
        <section data-testid="admin-pacotes-fixos" className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-white">{t.admin.pacotes.fixos}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th scope="col" className={th}>
                    {t.admin.pacotes.colunas.nome}
                  </th>
                  <th scope="col" className={th}>
                    {t.admin.pacotes.colunas.usuario}
                  </th>
                  <th scope="col" className={th}>
                    {t.admin.pacotes.colunas.bugs}
                  </th>
                </tr>
              </thead>
              <tbody>
                {dados.fixos.map((p) => (
                  <tr key={p.nome} data-testid="admin-pacote-linha" className="border-b border-slate-800">
                    <td className={`${td} font-mono`}>{p.nome}</td>
                    <td className={`${td} font-mono`}>{p.usuario}</td>
                    <td className={td}>
                      <ListaRecolhivel bugs={p.bugs} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {dados && (
        <section data-testid="admin-pacotes-proprios" className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-white">{t.admin.pacotes.proprios}</h2>
          {dados.proprios.length === 0 ? (
            <p className="text-sm text-slate-400">{t.admin.nenhum}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-800 text-slate-400">
                  <tr>
                    <th scope="col" className={th}>
                      {t.admin.pacotes.colunas.nome}
                    </th>
                    <th scope="col" className={th}>
                      {t.admin.pacotes.colunas.bugs}
                    </th>
                    <th scope="col" className={th}>
                      {t.admin.pacotes.colunas.usuarios}
                    </th>
                    <th scope="col" className={th}>
                      {t.admin.pacotes.colunas.criadoEm}
                    </th>
                    <th scope="col" className={th}>
                      {t.admin.pacotes.colunas.acoes}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {dados.proprios.map((p) => (
                    <tr key={p.nome} data-testid="admin-pacote-linha" className="border-b border-slate-800">
                      <td className={`${td} font-mono`}>{p.nome}</td>
                      <td className={td}>
                        <ListaRecolhivel bugs={p.bugs} />
                      </td>
                      <td className={td}>{p.usuarios.length > 0 ? p.usuarios.join(", ") : t.admin.vazio}</td>
                      <td className={td}>{formatRealBr(p.criado_em)}</td>
                      <td className={td}>
                        <div className="flex flex-col gap-2">
                          <div className="flex flex-wrap gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              data-testid="admin-pacote-editar"
                              aria-label={`${t.admin.pacotes.editar} ${p.nome}`}
                              onClick={() => abrirFormulario({ modo: "editar", pacote: p })}
                            >
                              {t.admin.pacotes.editar}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              data-testid="admin-pacote-excluir"
                              aria-label={`${t.admin.pacotes.excluir} ${p.nome}`}
                              onClick={() => {
                                setErro(null);
                                setExcluindo(p.nome);
                              }}
                            >
                              {t.admin.pacotes.excluir}
                            </Button>
                          </div>
                          {excluindo === p.nome && (
                            <ConfirmInline
                              pergunta={t.admin.pacotes.confirmarExclusao(p.nome)}
                              ocupado={ocupado}
                              onConfirmar={() => void excluir(p.nome)}
                              onCancelar={() => setExcluindo(null)}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
