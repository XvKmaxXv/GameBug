/**
 * Documentação oficial do produto: os markdown de `docs/produto/` na raiz do repositório, mais a página
 * "Comece aqui" (`docs/qa/requisitos-gamebug.md`, a carta da Bugs S.A. com os requisitos para o QA).
 */
export interface DocPage {
  slug: string;
  title: string;
  markdown: string;
}

const files = import.meta.glob<string>("../../../../docs/produto/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

function titleOf(markdown: string, fallback: string): string {
  const match = /^#\s+(.+)$/m.exec(markdown);
  return match?.[1]?.trim() ?? fallback;
}

/** Páginas na ordem dos nomes de arquivo (00-, 01-, ...). */
export const DOC_PAGES: readonly DocPage[] = Object.keys(files)
  .sort()
  .map((path) => {
    const slug = path.split("/").pop()!.replace(/\.md$/, "");
    const markdown = files[path]!;
    return { slug, title: titleOf(markdown, slug), markdown };
  });

const carta = import.meta.glob<string>("../../../../docs/qa/requisitos-gamebug.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** No arquivo, as páginas da documentação aparecem como código (`/docs/...`); no site, viram links. */
function linkarDocs(markdown: string): string {
  return markdown.replace(/`(\/docs\/[a-z0-9-]+)`/g, "[$1]($1)");
}

/** "Comece aqui": fica no topo do índice, em /docs/comece-aqui; /docs continua sendo a introdução. */
export const COMECE_AQUI: DocPage = {
  slug: "comece-aqui",
  title: "Comece aqui: carta da Bugs S.A.",
  markdown: linkarDocs(Object.values(carta)[0] ?? ""),
};
