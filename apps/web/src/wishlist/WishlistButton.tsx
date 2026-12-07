import type { GameDetail } from "@gamebug/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { errorMessage } from "@/api/errors";
import { useAuth } from "@/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { addToWishlist, removeFromWishlist, WISHLIST_KEY } from "./api";

/** Botão do detalhe do jogo: põe ou tira o jogo da lista de desejos. Sem data-testid (o detalhe é "sem_nada"). */
export function WishlistButton({ jogo }: { jogo: GameDetail }) {
  const { status } = useAuth();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [naLista, setNaLista] = useState(jogo.na_lista_desejos);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    setNaLista(jogo.na_lista_desejos);
    setErro(null);
  }, [jogo.id, jogo.na_lista_desejos]);

  // Sessão ainda carregando: não se sabe se é visitante (e se o jogo já está na lista); sem botão por ora.
  if (status === "carregando") return null;
  if (status !== "logado") {
    return (
      <Button
        type="button"
        variant="outline"
        aria-pressed="false"
        onClick={() => navigate(`/login?volta=${encodeURIComponent(`/jogos/${jogo.slug}`)}`)}
      >
        {t.desejos.adicionar}
      </Button>
    );
  }

  const alternar = async () => {
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    try {
      if (naLista) await removeFromWishlist(jogo.id);
      else await addToWishlist(jogo.id);
      setNaLista(!naLista);
      void client.invalidateQueries({ queryKey: WISHLIST_KEY });
    } catch (e) {
      setErro(errorMessage(e));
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
        onClick={() => void alternar()}
      >
        {naLista ? t.desejos.naLista : t.desejos.adicionar}
      </Button>
      {erro && (
        <p role="alert" className="self-center text-sm text-red-300">
          {erro}
        </p>
      )}
    </>
  );
}
