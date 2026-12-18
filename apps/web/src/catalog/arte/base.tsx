import type { ReactNode } from "react";

/**
 * Ilustrações fictícias das capas e da galeria. Cada jogo tem um tema: o céu (degradê por variante), o
 * cenário, o elemento principal ("herói", desenhado com a base em 0,0) e, se precisar, uma frente que
 * passa por cima dele. Tudo é SVG desenhado aqui: nenhuma arte de jogo real, nenhum arquivo externo.
 */
export type Variante = 0 | 1 | 2 | 3;
type Par = readonly [topo: string, base: string];

export interface Tema {
  readonly ceu: readonly [Par, Par, Par, Par];
  readonly cenario: (v: Variante) => ReactNode;
  readonly heroi: ReactNode;
  readonly frente?: (v: Variante) => ReactNode;
  /** Troca a posição padrão do herói em alguma variante. */
  readonly pose?: Partial<Record<Variante, string>>;
}

/** Posição do herói: capa, paisagem (herói pequeno), close-up e espelhado. */
export const POSE_PADRAO: Record<Variante, string> = {
  0: "translate(150 335)",
  1: "translate(222 318) scale(0.5)",
  2: "translate(150 300) scale(1.65)",
  3: "translate(120 335) scale(-0.9 0.9)",
};

/** Números pseudoaleatórios determinísticos (mulberry32): o mesmo desenho em toda instalação. */
export function sorteio(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function Estrelas({ n, semente, ate = 240 }: { n: number; semente: number; ate?: number }) {
  const r = sorteio(semente);
  return (
    <g fill="#ffffff">
      {Array.from({ length: n }, (_, i) => (
        <circle key={i} cx={r() * 300} cy={r() * ate} r={0.5 + r() * 1.4} opacity={0.35 + r() * 0.65} />
      ))}
    </g>
  );
}

export function Nuvem({
  x,
  y,
  s = 1,
  cor,
  op = 1,
}: {
  x: number;
  y: number;
  s?: number;
  cor: string;
  op?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={cor} opacity={op}>
      <ellipse cx="0" cy="0" rx="46" ry="16" />
      <circle cx="-18" cy="-10" r="18" />
      <circle cx="12" cy="-16" r="22" />
    </g>
  );
}

export function Pinheiro({ x, base, h, cor }: { x: number; base: number; h: number; cor: string }) {
  const l = h * 0.32;
  return (
    <g fill={cor}>
      <polygon points={`${x},${base - h} ${x - l},${base - h * 0.45} ${x + l},${base - h * 0.45}`} />
      <polygon points={`${x},${base - h * 0.75} ${x - l * 1.3},${base} ${x + l * 1.3},${base}`} />
    </g>
  );
}

export function Olhos({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle cx="-6" cy="0" r="8" fill="#facc15" opacity="0.22" />
      <circle cx="6" cy="0" r="8" fill="#facc15" opacity="0.22" />
      <ellipse cx="-6" cy="0" rx="3.2" ry="2.2" fill="#fde047" />
      <ellipse cx="6" cy="0" rx="3.2" ry="2.2" fill="#fde047" />
    </g>
  );
}
