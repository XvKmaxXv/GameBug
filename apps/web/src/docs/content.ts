/** Documentação oficial do produto: os markdown de `docs/produto/` na raiz do repositório. */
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
