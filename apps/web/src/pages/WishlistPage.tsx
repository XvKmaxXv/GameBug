import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { fetchWishlist, WISHLIST_KEY } from "@/wishlist/api";
import { WishlistList } from "@/wishlist/WishlistList";

export function WishlistPage() {
  const { status } = useAuth();
  const query = useQuery({ queryKey: WISHLIST_KEY, queryFn: fetchWishlist, enabled: status === "logado" });

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
      <h1 className="text-2xl font-bold text-white">{t.desejos.titulo}</h1>
      {query.isError ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-red-300">{t.desejos.erro}</p>
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>
            {t.desejos.tentarNovamente}
          </Button>
        </div>
      ) : !query.data ? (
        <p role="status" className="text-slate-400">
          {t.desejos.carregando}
        </p>
      ) : query.data.length === 0 ? (
        <div data-testid="lista-desejos-vazia" className="flex flex-col items-start gap-3">
          <p className="text-slate-200">{t.desejos.vazia}</p>
          <Link to="/jogos" className="text-violet-300 underline hover:text-violet-200">
            {t.desejos.verJogos}
          </Link>
        </div>
      ) : (
        <WishlistList itens={query.data} />
      )}
    </div>
  );
}
