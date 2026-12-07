import { useId } from "react";
import { cn } from "@/lib/utils";

interface SwitchProps {
  readonly rotulo: string;
  readonly ligado: boolean;
  readonly onAlternar: (novo: boolean) => void;
  readonly desativado?: boolean;
}

/** Interruptor: `button role="switch"` com o rótulo visível ligado por aria-labelledby. */
export function Switch({ rotulo, ligado, onAlternar, desativado }: SwitchProps) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <span id={id} className="text-sm text-slate-100">
        {rotulo}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={ligado}
        aria-labelledby={id}
        disabled={desativado}
        onClick={() => onAlternar(!ligado)}
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 disabled:opacity-50",
          ligado ? "bg-violet-600" : "bg-slate-700",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform",
            ligado && "translate-x-5",
          )}
        />
      </button>
    </div>
  );
}
