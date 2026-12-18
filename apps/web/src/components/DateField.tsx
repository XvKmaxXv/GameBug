import { parseDay } from "@gamebug/shared";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { maskDate } from "@/commerce/masks";
import { Calendar } from "@/components/Calendar";
import { inputClass } from "@/components/Field";
import { t } from "@/i18n/pt-BR";
import { DAYS_OPEN, GRID_PLAIN } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";

interface DateFieldProps {
  readonly label: string;
  /** `AAAA-MM-DD`, ou vazio quando o texto não é uma data válida. */
  readonly value: string;
  /** Recebe `AAAA-MM-DD` quando o texto forma uma data real, senão vazio. */
  readonly onChange: (valor: string) => void;
  readonly min: string;
  readonly max: string;
  readonly error?: string | undefined;
  /** O campo de texto perdeu o foco. */
  readonly onBlur?: () => void;
  readonly testId?: string;
}

/** `DD/MM/AAAA` → `AAAA-MM-DD`; null se não for uma data real. */
function lerBr(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  return m ? parseDay(`${m[3]}-${m[2]}-${m[1]}`) : null;
}

const paraBr = (dia: string) => dia.split("-").reverse().join("/");

/** Campo de data digitável (`DD/MM/AAAA`, com máscara) e botão que abre o calendário. */
export function DateField({ label, value, onChange, min, max, error, onBlur, testId }: DateFieldProps) {
  const id = useId();
  const pastOpen = useVariant(DAYS_OPEN);
  const plain = useVariant(GRID_PLAIN);
  const [texto, setTexto] = useState(value ? paraBr(value) : "");
  const [aberto, setAberto] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);
  const caixa = useRef<HTMLDivElement>(null);

  // Um valor vindo de fora (calendário, restauração) reescreve o texto; o que o usuário digita não é tocado.
  useEffect(() => {
    if (value && value !== lerBr(texto)) setTexto(paraBr(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só reage a `value`
  }, [value]);

  const digitar = (bruto: string) => {
    const novo = maskDate(bruto);
    setTexto(novo);
    onChange(lerBr(novo) ?? "");
  };

  const fechar = useCallback(() => {
    setAberto(false);
    botao.current?.focus();
  }, []);

  // O calendário é modal: com ele aberto, um clique fora não chega ao fundo, só fecha o calendário.
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: Event) => e.target instanceof Node && !caixa.current?.contains(e.target);
    const segurar = (e: MouseEvent) => {
      if (!fora(e)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const clicar = (e: MouseEvent) => {
      if (!fora(e)) return;
      segurar(e);
      fechar();
    };
    document.addEventListener("mousedown", segurar, true);
    document.addEventListener("click", clicar, true);
    return () => {
      document.removeEventListener("mousedown", segurar, true);
      document.removeEventListener("click", clicar, true);
    };
  }, [aberto, fechar]);

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative flex items-start gap-2">
        <input
          id={id}
          data-testid={testId}
          inputMode="numeric"
          autoComplete="off"
          placeholder={t.aluguel.formato}
          value={texto}
          onChange={(e) => digitar(e.target.value)}
          onBlur={onBlur}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-erro` : undefined}
          className={inputClass}
        />
        <button
          ref={botao}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={aberto}
          onClick={() => setAberto((a) => !a)}
          className="shrink-0 rounded-md border border-slate-700 px-3 py-2 text-sm text-slate-100 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-400"
        >
          {t.aluguel.escolherData}
        </button>
        {aberto && (
          <div ref={caixa} className="absolute left-0 top-full z-10 mt-1">
            <Calendar
              value={value}
              min={min}
              max={max}
              pastOpen={pastOpen}
              plain={plain}
              onSelect={(dia) => {
                onChange(dia);
                fechar();
              }}
              onClose={fechar}
            />
          </div>
        )}
      </div>
      {error && (
        <p id={`${id}-erro`} role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
