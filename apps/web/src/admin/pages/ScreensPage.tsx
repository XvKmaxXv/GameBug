import type { AdminScreens } from "@gamebug/shared";
import { useQuery } from "@tanstack/react-query";
import { errorMessage } from "@/api/errors";
import { t } from "@/i18n/pt-BR";
import { adminFetch } from "../api";

const th = "py-2 pr-4";
const td = "py-2 pr-4 align-top";

/** Telas do site (`/admin/telas`) e a classe de localizadores de cada uma. */
export function ScreensPage() {
  const query = useQuery({
    queryKey: ["admin", "screens"],
    queryFn: () => adminFetch<AdminScreens>("/screens"),
    retry: false,
  });

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-bold text-white">{t.admin.telas.titulo}</h1>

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

      {query.data && (
        <div className="overflow-x-auto">
          <table data-testid="admin-telas-tabela" className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th scope="col" className={th}>
                  {t.admin.telas.rota}
                </th>
                <th scope="col" className={th}>
                  {t.admin.telas.classificacao}
                </th>
              </tr>
            </thead>
            <tbody>
              {query.data.telas.map((tela) => (
                <tr key={tela.rota} className="border-b border-slate-800">
                  <td className={`${td} font-mono`}>{tela.rota}</td>
                  <td className={td}>{t.admin.telas[tela.classificacao]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
