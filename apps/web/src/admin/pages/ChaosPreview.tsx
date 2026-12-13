import type { AdminChaos } from "@gamebug/shared";
import { type FormEvent, useState } from "react";
import { errorMessage, fieldErrors } from "@/api/errors";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/Field";
import { t } from "@/i18n/pt-BR";
import { adminFetch } from "../api";
import { formatRelativo } from "../format";

const th = "py-2 pr-4";
const td = "py-2 pr-4 align-top";

/** Prévia do sorteio do `chaos_user` para uma seed: bugs e surpresas, sem fazer login. */
export function ChaosPreview() {
  const [seed, setSeed] = useState("");
  const [resultado, setResultado] = useState<AdminChaos | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  const ver = async (e: FormEvent) => {
    e.preventDefault();
    setCarregando(true);
    setErro(null);
    try {
      setResultado(await adminFetch<AdminChaos>(`/chaos?seed=${encodeURIComponent(seed)}`));
    } catch (falha) {
      setResultado(null);
      setErro(fieldErrors(falha).seed ?? errorMessage(falha));
    } finally {
      setCarregando(false);
    }
  };

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold text-white">{t.admin.chaos.titulo}</h2>
      <form onSubmit={(e) => void ver(e)} className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="admin-chaos-seed" className="text-sm font-medium">
            {t.admin.chaos.seed}
          </label>
          <input
            id="admin-chaos-seed"
            data-testid="admin-chaos-seed"
            autoComplete="off"
            className={inputClass}
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
          />
        </div>
        <Button type="submit" data-testid="admin-chaos-ver" disabled={carregando}>
          {carregando ? t.admin.chaos.vendo : t.admin.chaos.ver}
        </Button>
      </form>

      {erro && (
        <p role="alert" data-testid="admin-chaos-erro" className="text-sm text-red-300">
          {erro}
        </p>
      )}

      {resultado && (
        <div data-testid="admin-chaos-resultado" className="flex flex-col gap-4 text-sm">
          <p className="font-mono text-slate-300">
            CHAOS_BUG_COUNT: {resultado.chaos_bug_count} · BUGS_ENABLED: {String(resultado.bugs_enabled)}
          </p>
          {!resultado.bugs_enabled && <p className="text-amber-300">{t.admin.chaos.bugsDesligados}</p>}

          <div className="flex flex-col gap-2">
            <h3 className="font-medium text-slate-200">{t.admin.chaos.bugs}</h3>
            <ul className="flex flex-col gap-2">
              {resultado.bugs.map((b) => (
                <li key={b.codigo} className="rounded-md border border-slate-800 bg-slate-950 p-3">
                  <p className="font-mono font-semibold text-white">{b.codigo}</p>
                  <p className="text-slate-400">
                    {b.area} · {b.tipo} · {b.severidade}
                  </p>
                  <p className="mt-1">{b.descricao}</p>
                  <p className="text-slate-300">{b.sintoma}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="font-medium text-slate-200">{t.admin.chaos.surpresas}</h3>
            <p className="text-slate-400">{t.admin.chaos.dicaTempo}</p>
            {resultado.surpresas.length === 0 ? (
              <p className="text-slate-400">{t.admin.chaos.nenhumaSurpresa}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="border-b border-slate-800 text-slate-400">
                    <tr>
                      {Object.values(t.admin.chaos.colunas).map((c) => (
                        <th key={c} scope="col" className={th}>
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {resultado.surpresas.map((s, n) => (
                      <tr key={n} className="border-b border-slate-800">
                        <td className={td}>{s.tipo}</td>
                        <td className={td}>
                          {s.aviso_segundos === null ? t.admin.vazio : formatRelativo(s.aviso_segundos)}
                        </td>
                        <td className={td}>{formatRelativo(s.inicio_segundos)}</td>
                        <td className={td}>{formatRelativo(s.fim_segundos)}</td>
                        <td className={td}>{s.atraso_ms === null ? t.admin.vazio : `${s.atraso_ms} ms`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
