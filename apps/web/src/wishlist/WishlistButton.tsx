import type { GameDetail, WishlistItem } from "@gamebug/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { errorMessage } from "@/api/errors";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { RetryButton } from "@/incidents/RetryButton";
import { useRetry } from "@/incidents/useRetry";
import { t } from "@/i18n/pt-BR";
import { addToWishlist, fetchWishlist, removeFromWishlist, WISHLIST_KEY } from "./api";

/** Botão do detalhe do jogo: põe ou tira o jogo da lista de desejos. Sem data-testid (o detalhe é "sem_nada"). */
export function WishlistButton({ jogo }: { jogo: GameDetail }) {
  const { status } = useAuth();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [naLista, setNaLista] = useState(jogo.na_lista_desejos);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // A releitura é a da lista de desejos: é ela que diz se a ação que ficou sem resposta já valeu.
  const retry = useRetry(() =>
    client
      .fetchQuery({ queryKey: WISHLIST_KEY, queryFn: fetchWishlist, staleTime: 0 })
      .catch(() => undefined),
  );
  const { limpar } = retry;

  useEffect(() => {
    setNaLista(jogo.na_lista_desejos);
    setErro(null);
    limpar();
  }, [jogo.id, jogo.na_lista_desejos, limpar]);

  // Sessão ainda carregando: não se sabe se é visitante (e se o jogo já está na lista); sem botão por ora.
  if (status === "carregando") return null;
  if (status !== "logado") {
    return (
      <Button
        type="button"
        variant="outline"
        aria-pressed="false"
        onClick={() => void navigate(`/login?volta=${encodeURIComponent(`/jogos/${jogo.slug}`)}`)}
      >
        {t.desejos.adicionar}
      </Button>
    );
  }

  /** Põe (`colocar`) ou tira o jogo da lista. */
  const gravar = async (colocar: boolean): Promise<void> => {
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    retry.limpar();
    try {
      if (colocar) await addToWishlist(jogo.id);
      else await removeFromWishlist(jogo.id);
      setNaLista(colocar);
      void client.invalidateQueries({ queryKey: WISHLIST_KEY });
    } catch (e) {
      setErro(errorMessage(e));
      retry.falhou(e, async () => {
        const lista = client.getQueryData<WishlistItem[]>(WISHLIST_KEY);
        const esta = lista?.some((i) => i.jogo_id === jogo.id);
        // Relida a lista, a ação que já valeu não é repetida.
        if (esta === colocar) {
          setNaLista(colocar);
          setErro(null);
          retry.limpar();
        } else await gravar(colocar);
      });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        aria-pressed={naLista}
        aria-disabled={enviando || undefined}
        className="aria-disabled:opacity-50"
        onClick={() => void gravar(!naLista)}
      >
        {naLista ? t.desejos.naLista : t.desejos.adicionar}
      </Button>
      {erro && (
        <p role="alert" className="self-center text-sm text-red-300">
          {erro}
        </p>
      )}
      {erro && <RetryButton retry={retry} disabled={enviando} />}
    </>
  );
}
