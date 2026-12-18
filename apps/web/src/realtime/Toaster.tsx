import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { t } from "@/i18n/pt-BR";
import { LIVE_OFF } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";

export interface ToastInput {
  readonly titulo: string;
  readonly mensagem?: string;
  /** Anunciado de imediato (região `assertive`), como o aviso de manutenção. */
  readonly urgente?: boolean;
}

interface Toast extends ToastInput {
  readonly id: number;
}

export const TOAST_DURACAO_MS = 6000;
export const TOAST_MAXIMO = 3;

interface ToastValue {
  readonly toasts: readonly Toast[];
  readonly toast: (t: ToastInput) => void;
  readonly fechar: (id: number) => void;
}

const ToastContext = createContext<ToastValue | null>(null);

function useToastContext(): ToastValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useToasts fora do ToastProvider");
  return value;
}

/** Mostra um toast no canto inferior direito: some em 6 s; no máximo 3, o mais antigo sai primeiro. */
export function useToasts(): { toast: (t: ToastInput) => void } {
  const { toast } = useToastContext();
  return useMemo(() => ({ toast }), [toast]);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const seq = useRef(0);

  /** Os toasts na tela, fora do estado: o toast novo sabe na hora quem sai pelo limite. */
  const atuais = useRef<Toast[]>([]);

  const soltarTimer = (id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
  };

  const fechar = useCallback((id: number) => {
    soltarTimer(id);
    atuais.current = atuais.current.filter((x) => x.id !== id);
    setToasts(atuais.current);
  }, []);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = ++seq.current;
      const todos = [...atuais.current, { ...input, id }];
      // O que sai pelo limite leva junto o seu timer.
      for (const x of todos.slice(0, -TOAST_MAXIMO)) soltarTimer(x.id);
      atuais.current = todos.slice(-TOAST_MAXIMO);
      setToasts(atuais.current);
      timers.current.set(
        id,
        setTimeout(() => fechar(id), TOAST_DURACAO_MS),
      );
    },
    [fechar],
  );

  useEffect(() => {
    const pendentes = timers.current;
    return () => pendentes.forEach(clearTimeout);
  }, []);

  const value = useMemo(() => ({ toasts, toast, fechar }), [toasts, toast, fechar]);
  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

function ToastCard({ toast, fechar }: { toast: Toast; fechar: (id: number) => void }) {
  return (
    <div className="pointer-events-auto flex items-start gap-3 rounded-lg border border-slate-700 bg-slate-800 p-3 text-sm text-slate-100 shadow-lg">
      <div className="flex-1">
        <p className="font-semibold text-white">{toast.titulo}</p>
        {toast.mensagem && <p className="mt-1 text-slate-300">{toast.mensagem}</p>}
      </div>
      <button
        type="button"
        onClick={() => fechar(toast.id)}
        className="rounded px-2 py-1 text-xs font-medium text-slate-300 hover:bg-slate-700 hover:text-white"
      >
        {t.toasts.fechar}
      </button>
    </div>
  );
}

const POSICAO =
  "pointer-events-none fixed right-4 bottom-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2";

/** Os toasts, em regiões vivas: `polite` para as notificações e `assertive` para as urgentes. */
export function Toaster() {
  const { toasts, fechar } = useToastContext();
  const semAnuncio = useVariant(LIVE_OFF);
  const cards = (lista: readonly Toast[]) =>
    lista.map((x) => <ToastCard key={x.id} toast={x} fechar={fechar} />);

  if (semAnuncio) {
    // Variação de apresentação: os toasts numa div comum, fora das regiões vivas.
    return <div className={POSICAO}>{cards(toasts)}</div>;
  }
  return (
    <div className={POSICAO}>
      <div role="status" aria-live="polite" className="flex flex-col gap-2">
        {cards(toasts.filter((x) => !x.urgente))}
      </div>
      {/* Sem role="alert": a região fica sempre na página, e um alerta vazio confundiria os avisos da tela. */}
      <div aria-live="assertive" className="flex flex-col gap-2">
        {cards(toasts.filter((x) => x.urgente))}
      </div>
    </div>
  );
}
