import { type AdminPacks, type AdminUsers, adminUserCreateSchema } from "@gamebug/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactNode, useState } from "react";
import { errorMessage } from "@/api/errors";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/Field";
import { t } from "@/i18n/pt-BR";
import { adminDelete, adminFetch, adminPost } from "../api";
import { ConfirmInline } from "../ConfirmInline";
import { formatRealBr } from "../format";
import { useFocoAposExcluir } from "../useFocoAposExcluir";

const th = "py-2 pr-4";
const td = "py-2 pr-4 align-top";
const col = t.admin.usuarios.colunas;

function Tabela({ colunas, children }: { colunas: readonly string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-800 text-slate-400">
          <tr>
            {colunas.map((c) => (
              <th key={c} scope="col" className={th}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Secao({ titulo, testid, children }: { titulo: string; testid: string; children: ReactNode }) {
  return (
    <section data-testid={testid} className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-white">{titulo}</h2>
      {children}
    </section>
  );
}

/** Usuários do admin (`/admin/usuarios`): fixos, próprios (criar e excluir) e as contas do cadastro. */
export function UsersPage() {
  const client = useQueryClient();
  const usuarios = useQuery({
    queryKey: ["admin", "users"],
    queryFn: () => adminFetch<AdminUsers>("/users"),
    retry: false,
  });
  const pacotes = useQuery({
    queryKey: ["admin", "packs"],
    queryFn: () => adminFetch<AdminPacks>("/packs"),
    retry: false,
  });
  const [nome, setNome] = useState("");
  const [pacote, setPacote] = useState("");
  const [criando, setCriando] = useState(false);
  const [excluindo, setExcluindo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const dados = usuarios.data;
  const titulo = useFocoAposExcluir(excluindo);

  // Os pacotes mostram quais usuários próprios os usam.
  const reler = () => {
    void client.invalidateQueries({ queryKey: ["admin", "users"] });
    void client.invalidateQueries({ queryKey: ["admin", "packs"] });
  };

  const criar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    setExcluindo(null);
    const validacao = adminUserCreateSchema.safeParse({ usuario: nome, pacote });
    if (!validacao.success) {
      setErro(validacao.error.issues[0]?.message ?? t.erroGenerico);
      return;
    }
    setCriando(true);
    try {
      await adminPost("/users", validacao.data);
      setNome("");
      setPacote("");
      reler();
    } catch (falha) {
      setErro(errorMessage(falha));
    } finally {
      setCriando(false);
    }
  };

  const excluir = async (usuario: string) => {
    setOcupado(true);
    setErro(null);
    try {
      await adminDelete(`/users/${encodeURIComponent(usuario)}`);
      reler();
    } catch (falha) {
      setErro(errorMessage(falha));
    } finally {
      setExcluindo(null);
      setOcupado(false);
    }
  };

  const erroDaConsulta = usuarios.error ?? pacotes.error;

  return (
    <div className="flex flex-col gap-8">
      <h1 ref={titulo} tabIndex={-1} className="text-2xl font-bold text-white">
        {t.admin.usuarios.titulo}
      </h1>

      {usuarios.isPending && (
        <p role="status" className="text-slate-400">
          {t.admin.carregandoDados}
        </p>
      )}
      {erroDaConsulta && (
        <p role="alert" className="text-sm text-red-300">
          {errorMessage(erroDaConsulta)}
        </p>
      )}

      <form
        onSubmit={(e) => void criar(e)}
        className="flex flex-col gap-3 rounded-md border border-slate-800 p-4"
      >
        <h2 className="text-lg font-semibold text-white">{t.admin.usuarios.criar}</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="admin-usuario-nome" className="text-sm font-medium">
              {t.admin.usuarios.nome}
            </label>
            <input
              id="admin-usuario-nome"
              data-testid="admin-usuario-nome"
              autoComplete="off"
              className={inputClass}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="admin-usuario-pacote" className="text-sm font-medium">
              {t.admin.usuarios.pacote}
            </label>
            <select
              id="admin-usuario-pacote"
              data-testid="admin-usuario-pacote"
              className={`${inputClass} w-auto`}
              value={pacote}
              onChange={(e) => setPacote(e.target.value)}
            >
              <option value="">{t.admin.usuarios.escolhaPacote}</option>
              {pacotes.data && (
                <optgroup label={t.admin.usuarios.pacotesFixos}>
                  {pacotes.data.fixos.map((p) => (
                    <option key={p.nome} value={p.nome}>
                      {p.nome}
                    </option>
                  ))}
                </optgroup>
              )}
              {pacotes.data && pacotes.data.proprios.length > 0 && (
                <optgroup label={t.admin.usuarios.pacotesProprios}>
                  {pacotes.data.proprios.map((p) => (
                    <option key={p.nome} value={p.nome}>
                      {p.nome}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
          <Button type="submit" data-testid="admin-usuario-criar" disabled={criando}>
            {criando ? t.admin.usuarios.criando : t.admin.usuarios.criar}
          </Button>
        </div>
        <p className="text-sm text-slate-400">{t.admin.usuarios.nota}</p>
      </form>

      {erro && (
        <p role="alert" data-testid="admin-usuario-erro" className="text-sm text-red-300">
          {erro}
        </p>
      )}

      {dados && (
        <>
          <Secao titulo={t.admin.usuarios.fixos} testid="admin-usuarios-fixos">
            <Tabela colunas={[col.usuario, col.tipo, col.pacote]}>
              {dados.fixos.map((u) => (
                <tr key={u.usuario} data-testid="admin-usuario-linha" className="border-b border-slate-800">
                  <td className={`${td} font-mono`}>{u.usuario}</td>
                  <td className={td}>{u.tipo}</td>
                  <td className={`${td} font-mono`}>{u.pacote ?? t.admin.vazio}</td>
                </tr>
              ))}
            </Tabela>
          </Secao>

          <Secao titulo={t.admin.usuarios.proprios} testid="admin-usuarios-proprios">
            {dados.proprios.length === 0 ? (
              <p className="text-sm text-slate-400">{t.admin.nenhum}</p>
            ) : (
              <Tabela colunas={[col.usuario, col.pacote, col.criadoEm, col.ultimaSessao, col.acoes]}>
                {dados.proprios.map((u) => (
                  <tr key={u.usuario} data-testid="admin-usuario-linha" className="border-b border-slate-800">
                    <td className={`${td} font-mono`}>{u.usuario}</td>
                    <td className={`${td} font-mono`}>{u.pacote}</td>
                    <td className={td}>{formatRealBr(u.criado_em)}</td>
                    <td className={td}>{u.ultima_sessao ? formatRealBr(u.ultima_sessao) : t.admin.vazio}</td>
                    <td className={td}>
                      <div className="flex flex-col gap-2">
                        <div>
                          <Button
                            type="button"
                            variant="outline"
                            data-testid="admin-usuario-excluir"
                            aria-label={`${t.admin.usuarios.excluir} ${u.usuario}`}
                            onClick={() => {
                              setErro(null);
                              setExcluindo(u.usuario);
                            }}
                          >
                            {t.admin.usuarios.excluir}
                          </Button>
                        </div>
                        {excluindo === u.usuario && (
                          <ConfirmInline
                            pergunta={t.admin.usuarios.confirmarExclusao(u.usuario)}
                            ocupado={ocupado}
                            onConfirmar={() => void excluir(u.usuario)}
                            onCancelar={() => setExcluindo(null)}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </Tabela>
            )}
          </Secao>

          <Secao titulo={t.admin.usuarios.contas} testid="admin-usuarios-contas">
            {dados.contas.length === 0 ? (
              <p className="text-sm text-slate-400">{t.admin.nenhum}</p>
            ) : (
              <Tabela colunas={[col.email, col.status, col.criadoEm]}>
                {dados.contas.map((c) => (
                  <tr key={c.email} data-testid="admin-usuario-linha" className="border-b border-slate-800">
                    <td className={td}>{c.email}</td>
                    <td className={td}>{c.status}</td>
                    <td className={td}>{formatRealBr(c.criado_em)}</td>
                  </tr>
                ))}
              </Tabela>
            )}
          </Secao>
        </>
      )}
    </div>
  );
}
