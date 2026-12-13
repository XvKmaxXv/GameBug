import type { PackName } from "../bugs/packs";

/**
 * qa: sem bugs (referência) · fixed: pacote fixo de bugs · chaos: bugs sorteados pela seed ·
 * incident: sem bugs fixos, sofre incidentes de surpresa (Etapa 7).
 */
export type ProfileKind = "qa" | "fixed" | "chaos" | "incident";

export interface TestUserProfile {
  readonly username: string;
  readonly kind: ProfileKind;
  readonly pack: PackName | null;
}

const profile = (username: string, kind: ProfileKind, pack: PackName | null = null): TestUserProfile => ({
  username,
  kind,
  pack,
});

/** Usuários de teste pré-cadastrados. Os usuários do cadastro (Etapa 1) usam o perfil `qa`. */
export const PROFILES: Readonly<Record<string, TestUserProfile>> = {
  qa_user: profile("qa_user", "qa"),
  auth_bug_user: profile("auth_bug_user", "fixed", "auth"),
  checkout_bug_user: profile("checkout_bug_user", "fixed", "checkout"),
  rental_bug_user: profile("rental_bug_user", "fixed", "rental"),
  subscription_bug_user: profile("subscription_bug_user", "fixed", "subscription"),
  profile_bug_user: profile("profile_bug_user", "fixed", "profile"),
  resilience_bug_user: profile("resilience_bug_user", "fixed", "resilience"),
  visual_bug_user: profile("visual_bug_user", "fixed", "visual"),
  slow_user: profile("slow_user", "fixed", "slow"),
  flaky_user: profile("flaky_user", "fixed", "flaky"),
  unstable_user: profile("unstable_user", "incident"),
  chaos_user: profile("chaos_user", "chaos"),
};
