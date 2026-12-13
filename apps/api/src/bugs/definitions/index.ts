// ⚠️ Os desvios deste módulo são PROPOSITAIS (gabarito do treino de QA): não corrija, não remova, não "limpe".
import type { BugDefinition } from "../catalog";
import { AUTH_BUGS } from "./auth";
import { CATALOG_BUGS } from "./catalog";
import { CHECKOUT_BUGS } from "./checkout";
import { PROFILE_BUGS } from "./profile";
import { RENTAL_BUGS } from "./rental";
import { RESILIENCE_BUGS } from "./resilience";
import { SUBSCRIPTION_BUGS } from "./subscription";

/** Todas as definições de bugs, uma lista por área (`definitions/<area>.ts`). */
export const DEFINITIONS: readonly BugDefinition[] = [
  ...AUTH_BUGS,
  ...CATALOG_BUGS,
  ...CHECKOUT_BUGS,
  ...RENTAL_BUGS,
  ...SUBSCRIPTION_BUGS,
  ...PROFILE_BUGS,
  ...RESILIENCE_BUGS,
];
