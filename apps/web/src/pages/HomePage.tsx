import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";

export function HomePage() {
  return (
    <section className="flex flex-col items-center gap-6 py-16 text-center">
      <h1 className="text-5xl font-extrabold tracking-tight text-white sm:text-6xl">{t.app.nome}</h1>
      <p className="max-w-xl text-lg text-slate-300">{t.app.slogan}</p>
      <p className="rounded-full border border-violet-500/40 bg-violet-500/10 px-4 py-1 text-sm font-semibold text-violet-300">
        {t.home.emConstrucao}
      </p>
      <p className="text-slate-400">{t.home.descricao}</p>
      <Button asChild variant="outline">
        <Link to="/docs">{t.home.verDocumentacao}</Link>
      </Button>
    </section>
  );
}
