import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";

/** "Jogar": só navega para a tela do jogo; quem pede acesso à API é a própria tela. */
export function PlayButton({
  slug,
  desativado,
  className = "items-end",
}: {
  slug: string;
  desativado?: boolean;
  className?: string;
}) {
  const navigate = useNavigate();
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <Button type="button" disabled={desativado} onClick={() => void navigate(`/jogar/${slug}`)}>
        {t.biblioteca.jogar}
      </Button>
    </div>
  );
}
