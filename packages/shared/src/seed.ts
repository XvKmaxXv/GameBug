import { z } from "zod";

/** Seed válida: de 1 a 32 caracteres entre letras, números, '_' e '-'. */
export const SEED_REGEX = /^[A-Za-z0-9_-]{1,32}$/;

export const seedSchema = z
  .string()
  .regex(SEED_REGEX, "Seed inválida: use de 1 a 32 caracteres entre letras, números, '_' e '-'.");
