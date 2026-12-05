import { addDays, parseDay } from "@gamebug/shared";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { t } from "@/i18n/pt-BR";
import { cn } from "@/lib/utils";

interface CalendarProps {
  /** Dia escolhido (`AAAA-MM-DD`) ou vazio. */
  readonly value: string;
  readonly min: string;
  readonly max: string;
  /** Variação de apresentação: os dias antes de `min` ficam habilitados. */
  readonly pastOpen?: boolean;
  /** Variação de apresentação: grade sem teclado, sem nomes completos e sem aviso de dias desativados. */
  readonly plain?: boolean;
  readonly onSelect: (dia: string) => void;
  readonly onClose: () => void;
}

const pad = (n: number) => String(n).padStart(2, "0");

function partes(dia: string): [number, number, number] {
  const [a = 0, m = 1, d = 1] = dia.split("-").map(Number);
  return [a, m, d];
}

/** Soma meses mantendo o dia (ou o último do mês, se o mês de destino for mais curto). */
function addMonths(dia: string, n: number): string {
  const [a, m, d] = partes(dia);
  const alvo = new Date(Date.UTC(a, m - 1 + n, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  return `${alvo.getUTCFullYear()}-${pad(alvo.getUTCMonth() + 1)}-${pad(Math.min(d, ultimo))}`;
}

const rotuloMes = (dia: string) => {
  const [a, m] = partes(dia);
  return new Date(Date.UTC(a, m - 1, 1)).toLocaleDateString("pt-BR", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
};

const rotuloDia = (dia: string) => {
  const [a, m, d] = partes(dia);
  return new Date(Date.UTC(a, m - 1, d)).toLocaleDateString("pt-BR", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

/** Semanas (domingo a sábado) do mês do dia informado; `null` completa as pontas. */
function semanas(dia: string): (string | null)[][] {
  const [a, m] = partes(dia);
  const primeiro = new Date(Date.UTC(a, m - 1, 1)).getUTCDay();
  const total = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const base = `${a}-${pad(m)}-01`;
  const celulas: (string | null)[] = [
    ...Array<null>(primeiro).fill(null),
    ...Array.from({ length: total }, (_, i) => addDays(base, i)),
  ];
  while (celulas.length % 7 !== 0) celulas.push(null);
  return Array.from({ length: celulas.length / 7 }, (_, i) => celulas.slice(i * 7, i * 7 + 7));
}

/**
 * Calendário num diálogo, no padrão "Date Picker Dialog" da WAI-ARIA: grade com foco móvel, setas e
 * Page Up/Down para navegar, Enter escolhe e Esc fecha.
 */
export function Calendar({ value, min, max, pastOpen, plain, onSelect, onClose }: CalendarProps) {
  const titulo = useId();
  const raiz = useRef<HTMLDivElement>(null);
  const focarGrade = useRef(true);
  const inicial = parseDay(value) ?? min;
  const [foco, setFoco] = useState(inicial);

  const desativado = (dia: string) => (!pastOpen && dia < min) || dia > max;

  useEffect(() => {
    if (!focarGrade.current) return;
    focarGrade.current = false;
    raiz.current?.querySelector<HTMLElement>(`[data-dia="${foco}"]`)?.focus();
  }, [foco]);

  const mover = (novo: string) => {
    focarGrade.current = true;
    setFoco(novo);
  };

  const escolher = (dia: string) => {
    if (!desativado(dia)) onSelect(dia);
  };

  const teclaGrade = (e: KeyboardEvent<HTMLDivElement>) => {
    const passos: Record<string, () => string> = {
      ArrowLeft: () => addDays(foco, -1),
      ArrowRight: () => addDays(foco, 1),
      ArrowUp: () => addDays(foco, -7),
      ArrowDown: () => addDays(foco, 7),
      PageUp: () => addMonths(foco, -1),
      PageDown: () => addMonths(foco, 1),
    };
    const passo = passos[e.key];
    if (passo) {
      e.preventDefault();
      mover(passo());
    } else if (e.key === "Enter") {
      e.preventDefault();
      escolher(foco);
    }
  };

  const teclaDialogo = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && !plain) {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
    if (e.key === "Tab" && raiz.current) {
      const itens = [...raiz.current.querySelectorAll<HTMLElement>("button:not([tabindex='-1'])")];
      const primeiro = itens[0];
      const ultimo = itens[itens.length - 1];
      if (!primeiro || !ultimo) return;
      if (e.shiftKey && document.activeElement === primeiro) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primeiro.focus();
      }
    }
  };

  const navegar = (n: number) => setFoco(addMonths(foco, n));

  return (
    // As teclas vêm dos botões focados dentro do diálogo e da grade (padrão WAI-ARIA Date Picker Dialog).
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      ref={raiz}
      role="dialog"
      aria-modal="true"
      aria-label={t.aluguel.calendario}
      onKeyDown={teclaDialogo}
      className="w-72 rounded-lg border border-slate-700 bg-slate-900 p-3 shadow-lg"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <button type="button" onClick={() => navegar(-1)} className={botao}>
          {t.aluguel.mesAnterior}
        </button>
        <h3 id={titulo} aria-live="polite" className="text-sm font-semibold capitalize text-white">
          {rotuloMes(foco)}
        </h3>
        <button type="button" onClick={() => navegar(1)} className={botao}>
          {t.aluguel.proximoMes}
        </button>
      </div>

      {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus -- o foco fica nas células (foco móvel) */}
      <div
        role="grid"
        aria-labelledby={titulo}
        onKeyDown={plain ? undefined : teclaGrade}
        className="flex flex-col gap-1"
      >
        <div role="row" className="grid grid-cols-7 text-center text-xs text-slate-400">
          {t.aluguel.diasSemanaCurto.map((curto, i) => (
            <span key={i} role="columnheader" aria-label={t.aluguel.diasSemana[i]}>
              {curto}
            </span>
          ))}
        </div>
        {semanas(foco).map((semana, i) => (
          <div key={i} role="row" className="grid grid-cols-7">
            {semana.map((dia, j) =>
              dia === null ? (
                <span key={j} role="gridcell" aria-hidden="true" />
              ) : (
                <button
                  key={dia}
                  type="button"
                  role="gridcell"
                  data-dia={dia}
                  tabIndex={plain || dia === foco ? 0 : -1}
                  aria-label={plain ? undefined : rotuloDia(dia)}
                  aria-selected={dia === value}
                  aria-disabled={!plain && desativado(dia) ? true : undefined}
                  onClick={() => escolher(dia)}
                  className={cn(
                    "h-9 rounded text-sm focus-visible:outline-2 focus-visible:outline-violet-400",
                    dia === value ? "bg-violet-600 text-white" : "text-slate-100 hover:bg-slate-800",
                    desativado(dia) && "cursor-not-allowed text-slate-600 hover:bg-transparent",
                  )}
                >
                  {Number(dia.slice(8))}
                </button>
              ),
            )}
          </div>
        ))}
      </div>

      <button type="button" onClick={onClose} className={cn(botao, "mt-3")}>
        {t.aluguel.fechar}
      </button>
    </div>
  );
}

const botao =
  "rounded border border-slate-700 px-2 py-1 text-xs text-slate-100 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-400";
