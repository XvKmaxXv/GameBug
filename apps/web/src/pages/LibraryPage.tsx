import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { GameCover } from "@/catalog/cover";
import { fetchLibrary, LIBRARY_KEY } from "@/commerce/api";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { formatDay } from "@/lib/dates";

export function LibraryPage() {
  const { status } = useAuth();
  const query = useQuery({ queryKey: LIBRARY_KEY, queryFn: fetchLibrary, enabled: status === "logado" });
  const comprados = query.data?.comprados;

  if (!comprados) {
    if (query.isError) {
      return (
        <div role="alert" className="mx-auto flex max-w-3xl flex-col items-start gap-4 px-4 py-8">
          <p className="text-red-300">{t.biblioteca.erro}</p>
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>
            {t.biblioteca.tentarNovamente}
          </Button>
        </div>
      );
    }
    return (
      <p role="status" className="mx-auto max-w-3xl px-4 py-8 text-slate-400">
        {t.biblioteca.carregando}
      </p>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
      <h1 className="text-3xl font-bold text-white">{t.biblioteca.titulo}</h1>
      {comprados.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-slate-200">{t.biblioteca.vazia}</p>
          <Link to="/jogos" className="text-violet-300 underline hover:text-violet-200">
            {t.biblioteca.verJogos}
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {comprados.map((item) => (
            <li key={item.jogo_id} className="rounded-lg border border-slate-800 p-3">
              <Link to={`/jogos/${item.slug}`} className="flex items-center gap-4">
                <GameCover slug={item.slug} nome={item.nome} className="h-20 w-16 shrink-0 rounded" />
                <div className="flex flex-col gap-1">
                  <span className="font-semibold text-white">{item.nome}</span>
                  <span className="text-sm text-slate-400">
                    {t.biblioteca.compradoEm(formatDay(item.comprado_em))}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
