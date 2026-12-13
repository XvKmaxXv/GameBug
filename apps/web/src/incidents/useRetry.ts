import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import { NetworkError } from "@/api/client";
import { isRetryable } from "@/api/errors";

interface Pendente {
  readonly refazer: () => Promise<unknown>;
  /** Sem resposta: a ação pode ter sido gravada, então os dados são relidos antes de repetir. */
  readonly reler: boolean;
}

export interface Retry {
  /** Registra a falha de uma ação: sem resposta ou 503, oferece "Tentar de novo" com `refazer`. */
  readonly falhou: (erro: unknown, refazer: () => Promise<unknown>) => void;
  /** Tira a oferta (a ação começou de novo ou deu certo). */
  readonly limpar: () => void;
  /** Há uma ação para repetir. */
  readonly disponivel: boolean;
  /** "Tentar de novo" em andamento (releitura + ação): o botão fica desativado. */
  readonly repetindo: boolean;
  readonly tentarDeNovo: () => Promise<void>;
}

/**
 * "Tentar de novo" das ações da tela. Depois de uma falha sem resposta, relê os dados (por padrão, todas as
 * consultas; `reler` troca isso) e só então repete a ação, para não gravar duas vezes o que já foi gravado.
 * Depois de um 503, nada foi gravado: repete direto. Uma repetição por vez.
 */
export function useRetry(reler?: () => Promise<unknown>): Retry {
  const client = useQueryClient();
  const [pendente, setPendente] = useState<Pendente | null>(null);
  const [repetindo, setRepetindo] = useState(false);
  const atual = useRef<Pendente | null>(null);
  const emAndamento = useRef(false);
  const relerRef = useRef(reler);
  relerRef.current = reler;

  const guardar = useCallback((p: Pendente | null) => {
    atual.current = p;
    setPendente(p);
  }, []);

  const falhou = useCallback(
    (erro: unknown, refazer: () => Promise<unknown>) =>
      guardar(isRetryable(erro) ? { refazer, reler: erro instanceof NetworkError } : null),
    [guardar],
  );
  const limpar = useCallback(() => guardar(null), [guardar]);

  const tentarDeNovo = useCallback(async () => {
    const p = atual.current;
    if (!p || emAndamento.current) return;
    emAndamento.current = true;
    setRepetindo(true);
    try {
      if (p.reler) await (relerRef.current ?? (() => client.invalidateQueries()))();
      // A própria ação limpa a oferta ao começar e a refaz se falhar de novo.
      await p.refazer();
    } finally {
      emAndamento.current = false;
      setRepetindo(false);
    }
  }, [client]);

  return useMemo(
    () => ({ falhou, limpar, disponivel: pendente !== null, repetindo, tentarDeNovo }),
    [falhou, limpar, pendente, repetindo, tentarDeNovo],
  );
}
