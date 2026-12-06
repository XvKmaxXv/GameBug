import { PLAN_NAME, type Subscription } from "@gamebug/shared";
import { t } from "@/i18n/pt-BR";

/** "Minha assinatura": o plano e o status em português (as ações e o histórico entram na Task 8). */
export function MySubscription({ assinatura }: { assinatura: Subscription }) {
  return (
    <section
      data-testid="minha-assinatura"
      aria-labelledby="minha-assinatura-titulo"
      className="flex flex-col gap-3 rounded-lg border border-slate-800 p-4"
    >
      <h2 id="minha-assinatura-titulo" className="text-xl font-semibold text-white">
        {t.assinatura.minha}
      </h2>
      <dl className="flex flex-col gap-1 text-sm">
        <div className="flex gap-2">
          <dt className="text-slate-400">{t.assinatura.plano}</dt>
          <dd data-testid="assinatura-plano" className="text-slate-100">
            {PLAN_NAME[assinatura.plano]}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-slate-400">{t.assinatura.status}</dt>
          <dd data-testid="assinatura-status" className="text-slate-100">
            {t.assinatura.statusNome[assinatura.status]}
          </dd>
        </div>
      </dl>
    </section>
  );
}
