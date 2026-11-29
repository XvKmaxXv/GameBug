import { GAMES } from "./games";

export interface FixedReviewData {
  readonly gameId: number;
  readonly autor: string;
  readonly nota: number;
  readonly comentario: string;
  readonly data: string;
}

/** Notas das avaliações fixas, por slug. A média de cada jogo sai daqui. */
const NOTAS: Readonly<Record<string, readonly number[]>> = {
  "cavaleiros-da-aurora": [5, 4, 5, 4],
  "estrela-de-ferro": [5, 4, 4, 5, 4, 5],
  "vale-dos-ecos": [4, 5, 4],
  "rally-das-dunas": [4, 4, 3],
  "cidadela-sombria": [5, 5, 4, 3],
  "copa-das-nuvens": [3, 4, 4],
  "reino-de-quartzo": [4, 4, 5],
  "labirinto-de-vidro": [5, 4, 4],
  "fronteira-carmesim": [5, 5, 5, 4],
  "cronicas-de-ambar": [4, 5, 4, 4],
  "pista-neon": [3, 3, 4],
  "ultimo-farol": [4, 4, 4, 5],
  "imperio-das-areias": [3, 4, 3],
  "quebra-cuca-estelar": [4, 3, 4],
  "tempestade-de-aco": [4, 4, 5, 3],
  "jardim-das-runas": [5, 4, 5, 5],
  "arena-de-gelo": [3, 3, 3],
  "navegantes-do-abismo": [4, 4, 3, 4],
  "colmeia-mecanica": [4, 5, 4, 4, 4],
  "noite-sem-lua": [3, 4, 2],
  "drift-urbano": [4, 4, 4],
  "lenda-do-lobo-branco": [5, 4, 4],
  "torres-de-cristal": [4, 3, 3],
  "eco-do-oceano": [5, 5, 4],
  "cesta-relampago": [3, 4, 3],
  "mascara-de-cinzas": [4, 5, 4, 5],
  "piloto-das-estrelas": [4, 4, 3],
  "senhores-do-vento": [4, 4, 5],
  "pequeno-alquimista": [5, 4, 5],
  "ruinas-do-norte": [4, 3, 4, 4],
  "kart-dos-ventos": [4, 5, 4],
  "casa-dos-espelhos": [4, 4, 5, 4],
  "legiao-das-mares": [4, 5, 5, 4],
  "tenis-galactico": [3, 3, 4],
  "coracao-de-golem": [5, 4, 4, 4],
  "fuga-do-laboratorio": [4, 4, 4, 3],
  "asas-de-papel": [5, 4, 4],
  "sombras-de-ebano": [2, 3, 3],
  "conquista-celeste": [4, 4, 4, 4],
  "turbo-cometa": [4, 4, 5, 3, 4],
};

const AUTORES = [
  "Bia Rocha",
  "Caio Mendes",
  "Duda Lima",
  "Enzo Prado",
  "Fê Castro",
  "Gabi Nunes",
  "Hugo Teles",
  "Isa Moraes",
  "João Paiva",
  "Lia Farias",
  "Malu Reis",
  "Nico Alves",
];

const COMENTARIOS: Readonly<Record<number, readonly string[]>> = {
  5: [
    "Simplesmente incrível, joguei até de madrugada.",
    "Um dos melhores que já joguei.",
    "Perfeito do começo ao fim.",
  ],
  4: [
    "Muito bom, só achei o final um pouco corrido.",
    "Divertido e bem feito, recomendo.",
    "Gostei bastante, vale o preço.",
  ],
  3: [
    "Legal, mas fica repetitivo depois de um tempo.",
    "Nada de especial, porém diverte.",
    "Mediano, esperava um pouco mais.",
  ],
  2: ["Achei confuso e cansativo.", "Tem boas ideias, mas a execução decepciona."],
  1: ["Não consegui gostar.", "Muitos problemas para recomendar."],
};

/** Avaliações fixas: autores, comentários e datas saem de regras fixas, então são sempre as mesmas. */
export const FIXED_REVIEWS: readonly FixedReviewData[] = GAMES.flatMap((game) =>
  (NOTAS[game.slug] ?? []).map((nota, i) => {
    const opcoes = COMENTARIOS[nota]!;
    const mes = String(((game.id + i) % 12) + 1).padStart(2, "0");
    const dia = String(((game.id * 3 + i * 7) % 27) + 1).padStart(2, "0");
    return {
      gameId: game.id,
      autor: AUTORES[(game.id * 5 + i) % AUTORES.length]!,
      nota,
      comentario: opcoes[(game.id + i) % opcoes.length]!,
      data: `2025-${mes}-${dia}T12:00:00.000Z`,
    };
  }),
);
