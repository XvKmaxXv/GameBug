import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Navigate, NavLink, useParams } from "react-router-dom";
import { COMECE_AQUI, DOC_PAGES, type DocPage } from "@/docs/content";
import { t } from "@/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { NotFoundPage } from "./NotFoundPage";

/** Ordem do índice: "Comece aqui" no topo, depois as páginas do produto. */
const INDICE: readonly DocPage[] = [COMECE_AQUI, ...DOC_PAGES];

export function DocsPage() {
  const { slug } = useParams();
  const page = slug ? INDICE.find((p) => p.slug === slug) : DOC_PAGES[0];

  if (!page) return <NotFoundPage />;
  // A introdução mora em /docs (é para lá que o índice aponta): o endereço com o slug dela não duplica a página.
  if (slug && slug === DOC_PAGES[0]?.slug) return <Navigate to="/docs" replace />;

  return (
    <div className="grid gap-8 md:grid-cols-[14rem_1fr]">
      <aside>
        <nav aria-label={t.docs.indice}>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {t.docs.titulo}
          </p>
          <ul className="flex flex-col gap-1">
            {INDICE.map((p) => (
              <li key={p.slug}>
                <NavLink
                  to={p === DOC_PAGES[0] ? "/docs" : `/docs/${p.slug}`}
                  end
                  className={cn(
                    "block rounded-md px-3 py-2 text-sm hover:bg-slate-800",
                    p.slug === page.slug ? "bg-slate-800 text-white" : "text-slate-300",
                  )}
                  aria-current={p.slug === page.slug ? "page" : undefined}
                >
                  {p.title}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <article className="docs-content min-w-0">
        <Markdown remarkPlugins={[remarkGfm]}>{page.markdown}</Markdown>
      </article>
    </div>
  );
}
