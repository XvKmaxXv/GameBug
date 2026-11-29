import { useEffect, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { hasVariant } from "./flags";

/**
 * Variação de apresentação do catálogo: só vale com login. As flags guardadas no localStorage (que
 * sobrevivem à sessão para o aviso de expiração) nunca valem para um visitante anônimo.
 */
export function useVariant(id: string): boolean {
  const { status } = useAuth();
  const [ligada, setLigada] = useState(false);

  useEffect(() => {
    if (status !== "logado") {
      setLigada(false);
      return;
    }
    let ativo = true;
    void hasVariant(id).then((v) => ativo && setLigada(v));
    return () => {
      ativo = false;
    };
  }, [id, status]);

  return ligada;
}
