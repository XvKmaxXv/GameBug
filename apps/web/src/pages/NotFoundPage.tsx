import { Link } from "react-router-dom";
import { t } from "@/i18n/pt-BR";

export function NotFoundPage() {
  return (
    <section className="flex flex-col items-center gap-4 py-16 text-center">
      <p aria-hidden="true" className="text-6xl font-extrabold text-violet-400">
        404
      </p>
      <h1 className="text-2xl font-bold text-white">{t.erros.naoEncontrado}</h1>
      <Link to="/" className="text-violet-300 underline underline-offset-4 hover:text-violet-200">
        {t.erros.voltarInicio}
      </Link>
    </section>
  );
}
