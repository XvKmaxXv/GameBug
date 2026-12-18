import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

interface SliderProps {
  value: number;
  min: number;
  max: number;
  step: number;
  /** Nome acessível do controle (vai no "thumb", que tem role="slider"). */
  label: string;
  /** Texto lido pelo leitor de tela para o valor (ex.: "R$ 120"); sem ele, só o número. */
  valueText?: (v: number) => string;
  onValueChange: (v: number) => void;
  /** Chamado ao soltar (mouse, toque ou teclado). */
  onValueCommit: (v: number) => void;
  testId?: string;
  className?: string;
}

/** Controle deslizante de um valor só, sobre o Radix Slider. */
export function Slider({
  value,
  min,
  max,
  step,
  label,
  valueText,
  onValueChange,
  onValueCommit,
  testId,
  className,
}: SliderProps) {
  return (
    <SliderPrimitive.Root
      className={cn("relative flex h-5 w-full touch-none select-none items-center", className)}
      value={[value]}
      min={min}
      max={max}
      step={step}
      onValueChange={([v]) => v !== undefined && onValueChange(v)}
      onValueCommit={([v]) => v !== undefined && onValueCommit(v)}
    >
      <SliderPrimitive.Track className="relative h-1.5 grow overflow-hidden rounded-full bg-slate-700">
        <SliderPrimitive.Range className="absolute h-full bg-violet-500" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb
        aria-label={label}
        aria-valuetext={valueText?.(value)}
        data-testid={testId}
        className="block h-5 w-5 rounded-full border-2 border-violet-400 bg-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
      />
    </SliderPrimitive.Root>
  );
}
