import { useId } from "react";
import { t } from "@/i18n/pt-BR";
import { POSE_PADRAO, TEMAS } from "./arte";

export interface CoverRecipe {
  readonly cores: readonly [string, string, string];
  readonly forma: "ondas" | "picos" | "circulos" | "grade";
  readonly angulo: number;
}

const PALETAS: readonly (readonly [string, string, string])[] = [
  ["#1e1b4b", "#7c3aed", "#f472b6"],
  ["#0f172a", "#0ea5e9", "#a7f3d0"],
  ["#1c1917", "#ea580c", "#fde68a"],
  ["#052e16", "#16a34a", "#d9f99d"],
  ["#2e1065", "#c026d3", "#fbcfe8"],
  ["#082f49", "#06b6d4", "#e0f2fe"],
  ["#450a0a", "#dc2626", "#fecaca"],
  ["#172554", "#6366f1", "#fef08a"],
  ["#134e4a", "#14b8a6", "#ccfbf1"],
  ["#3b0764", "#9333ea", "#fdba74"],
];
const FORMAS: readonly CoverRecipe["forma"][] = ["ondas", "picos", "circulos", "grade"];

/** Hash FNV-1a de 32 bits: a mesma string sempre dá o mesmo número. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** Receita visual de um jogo, derivada só do slug (sempre igual em toda instalação). */
export function coverRecipe(slug: string): CoverRecipe {
  const h = hash(slug);
  return {
    cores: PALETAS[h % PALETAS.length]!,
    forma: FORMAS[(h >>> 8) % FORMAS.length]!,
    angulo: (h >>> 16) % 360,
  };
}

function Formas({ r, semente }: { r: CoverRecipe; semente: number }) {
  const [, meio, luz] = r.cores;
  const desloca = (semente * 37) % 100;
  switch (r.forma) {
    case "ondas":
      return (
        <>
          {[0, 1, 2, 3].map((i) => (
            <path
              key={i}
              d={`M0 ${220 + i * 45 - desloca / 3} Q75 ${170 + i * 45} 150 ${220 + i * 45} T300 ${210 + i * 45} V400 H0 Z`}
              fill={i % 2 ? meio : luz}
              opacity={0.25 + i * 0.15}
            />
          ))}
        </>
      );
    case "picos":
      return (
        <>
          {[0, 1, 2].map((i) => (
            <polygon
              key={i}
              points={`${-40 + i * 110 + desloca / 2},400 ${60 + i * 110},${150 + i * 30} ${160 + i * 110 - desloca / 3},400`}
              fill={i % 2 ? luz : meio}
              opacity={0.45 + i * 0.15}
            />
          ))}
        </>
      );
    case "circulos":
      return (
        <>
          {[0, 1, 2, 3].map((i) => (
            <circle
              key={i}
              cx={60 + ((i * 83 + desloca) % 200)}
              cy={120 + ((i * 61 + desloca * 2) % 220)}
              r={30 + i * 18}
              fill={i % 2 ? meio : luz}
              opacity={0.3 + i * 0.12}
            />
          ))}
        </>
      );
    case "grade":
      return (
        <g opacity={0.55}>
          {Array.from({ length: 6 }, (_, i) => (
            <rect
              key={i}
              x={20 + ((i * 47 + desloca) % 240)}
              y={60 + i * 50}
              width={60 + ((i * 29) % 80)}
              height={26}
              rx={6}
              fill={i % 2 ? meio : luz}
            />
          ))}
        </g>
      );
  }
}

/**
 * Capa (variante 0) ou imagem da galeria (1 a 3) de um jogo, em SVG gerado a partir do slug.
 * `data-capa` diz de qual slug é a arte desenhada.
 */
export function GameCover({
  slug,
  nome,
  variante = 0,
  className,
}: {
  slug: string;
  nome: string;
  variante?: 0 | 1 | 2 | 3;
  className?: string;
}) {
  const r = coverRecipe(slug);
  const [fundo, meio] = r.cores;
  // Id único por SVG: o mesmo jogo pode aparecer duas vezes na página (carrossel e vitrine, imagem grande e
  // miniatura); com ids repetidos o navegador usaria o degradê do primeiro, mesmo escondido.
  const id = `g${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const rotulo = variante === 0 ? `${t.catalogo.capaDe} ${nome}` : t.catalogo.imagemDe(variante, nome);
  const tema = TEMAS[slug];
  if (tema) {
    const [topo, base] = tema.ceu[variante];
    return (
      <svg
        role="img"
        aria-label={rotulo}
        data-capa={slug}
        viewBox="0 0 300 400"
        preserveAspectRatio="xMidYMid slice"
        className={className}
      >
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={topo} />
            <stop offset="1" stopColor={base} />
          </linearGradient>
          <linearGradient id={`${id}t`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#020617" stopOpacity="0" />
            <stop offset="1" stopColor="#020617" stopOpacity="0.85" />
          </linearGradient>
        </defs>
        <rect width="300" height="400" fill={`url(#${id})`} />
        {tema.cenario(variante)}
        <g transform={tema.pose?.[variante] ?? POSE_PADRAO[variante]}>{tema.heroi}</g>
        {tema.frente?.(variante)}
        {variante === 0 && (
          <>
            <rect y="290" width="300" height="110" fill={`url(#${id}t)`} />
            <text
              x="20"
              y="375"
              fill="#ffffff"
              fontFamily="system-ui, sans-serif"
              fontSize="26"
              fontWeight="800"
              aria-hidden="true"
            >
              {nome.length > 18 ? `${nome.slice(0, 17)}…` : nome}
            </text>
          </>
        )}
      </svg>
    );
  }
  return (
    <svg
      role="img"
      aria-label={rotulo}
      data-capa={slug}
      viewBox="0 0 300 400"
      preserveAspectRatio="xMidYMid slice"
      className={className}
    >
      <defs>
        <linearGradient id={id} gradientTransform={`rotate(${(r.angulo + variante * 70) % 360} 0.5 0.5)`}>
          <stop offset="0" stopColor={fundo} />
          <stop offset="1" stopColor={meio} />
        </linearGradient>
      </defs>
      <rect width="300" height="400" fill={`url(#${id})`} />
      <Formas r={r} semente={variante + 1} />
      {variante === 0 && (
        <text
          x="20"
          y="370"
          fill="#ffffff"
          fontFamily="system-ui, sans-serif"
          fontSize="26"
          fontWeight="800"
          aria-hidden="true"
        >
          {nome.length > 18 ? `${nome.slice(0, 17)}…` : nome}
        </text>
      )}
    </svg>
  );
}
