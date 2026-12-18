import type { Tema } from "./base";
import { TEMAS_1 } from "./temas-1";
import { TEMAS_2 } from "./temas-2";
import { TEMAS_3 } from "./temas-3";
import { TEMAS_4 } from "./temas-4";
import { TEMAS_5 } from "./temas-5";

export { POSE_PADRAO, type Tema, type Variante } from "./base";

/** Tema ilustrado de cada jogo, pelo slug. */
export const TEMAS: Readonly<Record<string, Tema>> = {
  ...TEMAS_1,
  ...TEMAS_2,
  ...TEMAS_3,
  ...TEMAS_4,
  ...TEMAS_5,
};
