import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { retryAfterSeconds, UNAVAILABLE_EVENT, type UnavailableDetail } from "@/api/client";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { RETRY_MANUAL, VIEW_DROP } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";
import { useToasts } from "@/realtime/Toaster";

/** Limites da espera entre as tentativas, em segundos (o `Retry-After` dentro deles). */
export const ESPERA_MIN_S = 2;
export const ESPERA_MAX_S = 10;

const espera = (retryAfter: number) => Math.min(ESPERA_MAX_S, Math.max(ESPERA_MIN_S, retryAfter)) * 1000;

type Aviso = Pick<UnavailableDetail, "motivo" | "detail">;

interface IncidentOverlayProps {
  readonly children: ReactNode;
  /** Avisado quando o aviso aparece (true) e some (false): quem chama deixa o resto da tela inerte. */
  readonly onBloqueio?: (bloqueado: boolean) => void;
}

/**
 * Envolve a página atual. Num 503 de site fora do ar ou em manutenção (`gb:indisponivel`), mostra por cima
 * dela um aviso de página inteira, sem desmontá-la, e tenta de novo (`GET /api/auth/me`) no tempo do
 * `Retry-After` (de 2 a 10 s) até o servidor voltar. A volta tira o aviso, relê os dados e avisa num toast.
 * Novos 503 com o aviso aberto (o canal tenta reabrir a cada 5 s, a página relê dados) só podem antecipar
 * a próxima tentativa, nunca adiá-la.
 */
export function IncidentOverlay({ children, onBloqueio }: IncidentOverlayProps) {
  const client = useQueryClient();
  const { toast } = useToasts();
  const telaVazia = useVariant(VIEW_DROP);
  const manual = useVariant(RETRY_MANUAL);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [vazia, setVazia] = useState(false);
  /** Hora (Date.now) da próxima tentativa automática; null sem aviso. */
  const [prazo, setPrazo] = useState<number | null>(null);
  const [agora, setAgora] = useState(() => Date.now());
  const tentando = useRef(false);
  const montado = useRef(true);
  const botao = useRef<HTMLButtonElement>(null);

  const variacoes = useRef({ telaVazia, manual });
  variacoes.current = { telaVazia, manual };
  const bloqueio = useRef(onBloqueio);
  bloqueio.current = onBloqueio;

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  useEffect(() => {
    const ouvir = (ev: Event) => {
      const { motivo, detail, retryAfter } = (ev as CustomEvent<UnavailableDetail>).detail;
      if (variacoes.current.telaVazia && motivo === "manutencao") {
        // Variação de apresentação: na manutenção, a página some, sem aviso nem botão, até recarregar.
        setVazia(true);
        return;
      }
      setAviso((atual) => (atual?.motivo === motivo && atual.detail === detail ? atual : { motivo, detail }));
      const proxima = Date.now() + espera(retryAfter);
      setPrazo((atual) => (atual === null ? proxima : Math.min(atual, proxima)));
    };
    window.addEventListener(UNAVAILABLE_EVENT, ouvir);
    return () => window.removeEventListener(UNAVAILABLE_EVENT, ouvir);
  }, []);

  const tentar = useCallback(async () => {
    if (tentando.current) return;
    tentando.current = true;
    let resposta: Response | null = null;
    try {
      resposta = await fetch("/api/auth/me", { credentials: "include" });
    } catch {
      resposta = null;
    } finally {
      tentando.current = false;
    }
    if (!montado.current) return;
    if (resposta && (resposta.status === 200 || resposta.status === 401)) {
      setAviso(null);
      setPrazo(null);
      void client.invalidateQueries();
      toast({ titulo: t.incidentes.voltou });
      return;
    }
    // Ainda fora (503) ou sem resposta: recomeça a contagem, pelo novo Retry-After se houver.
    setPrazo(Date.now() + espera(resposta ? retryAfterSeconds(resposta) : 0));
  }, [client, toast]);

  const aberto = aviso !== null && !vazia;

  // Uma vez por abertura: o resto da tela fica inerte e o foco vai para "Tentar de novo"; ao fechar, volta.
  useEffect(() => {
    if (!aberto) return;
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    bloqueio.current?.(true);
    botao.current?.focus();
    return () => {
      bloqueio.current?.(false);
      if (anterior?.isConnected) anterior.focus();
    };
  }, [aberto]);

  useEffect(() => {
    if (!aberto || prazo === null || manual) return;
    setAgora(Date.now());
    const contagem = setInterval(() => setAgora(Date.now()), 1000);
    const tentativa = setTimeout(() => void tentar(), Math.max(0, prazo - Date.now()));
    return () => {
      clearInterval(contagem);
      clearTimeout(tentativa);
    };
  }, [aberto, prazo, manual, tentar]);

  if (vazia) return null;

  const restante = prazo === null ? 0 : Math.max(0, Math.ceil((prazo - agora) / 1000));

  return (
    <>
      {children}
      {aviso &&
        createPortal(
          <div
            role="alert"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 px-4"
          >
            <div className="flex max-w-md flex-col items-center gap-4 rounded-lg border border-slate-700 bg-slate-900 p-6 text-center">
              <h2 className="text-2xl font-bold text-white">{t.incidentes.titulo[aviso.motivo]}</h2>
              <p className="text-slate-200">{aviso.detail}</p>
              {/* Variação de apresentação: sem tentativa automática, sem contagem. */}
              {!manual && <p className="text-sm text-slate-400">{t.incidentes.tentaremos(restante)}</p>}
              <Button
                ref={botao}
                type="button"
                onClick={() => {
                  // Variação de apresentação: o botão não faz nada até recarregar a página.
                  if (!manual) void tentar();
                }}
              >
                {t.incidentes.tentarDeNovo}
              </Button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
