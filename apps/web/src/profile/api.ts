import { type HistoryPage, historyPageSchema, type Profile, type UpdateProfile } from "@gamebug/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { apiFetch } from "@/api/client";
import { useAuth } from "@/auth/AuthProvider";

export const PROFILE_KEY = ["profile"] as const;
export const HISTORY_KEY = ["profile-history"] as const;

export const fetchProfile = () => apiFetch<Profile>("/profile");

export const updateProfile = (body: UpdateProfile) =>
  apiFetch<Profile>("/profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

/** Envia a foto como multipart (`arquivo`); o navegador define o Content-Type com o boundary. */
export function uploadAvatar(file: File): Promise<Profile> {
  const form = new FormData();
  form.append("arquivo", file);
  return apiFetch<Profile>("/profile/avatar", { method: "POST", body: form });
}

export const removeAvatar = () => apiFetch<void>("/profile/avatar", { method: "DELETE" });

/** Muda a cada envio ou remoção, para o navegador não mostrar a foto antiga do cache. */
let versaoAvatar = 0;
export const bumpAvatarVersion = () => {
  versaoAvatar = Date.now();
};
export const currentAvatarVersion = () => versaoAvatar;

export const avatarUrl = (versao: number) => `/api/profile/avatar?v=${versao}`;

/** Depois de toda mutação do perfil: relê o perfil e o `me` (nome e foto do cabeçalho). */
export function useAfterProfileChange(): () => Promise<void> {
  const client = useQueryClient();
  const { recarregar } = useAuth();
  return useCallback(async () => {
    await client.invalidateQueries({ queryKey: PROFILE_KEY });
    await recarregar?.();
  }, [client, recarregar]);
}

export type HistoryOrder = "data" | "valor";
export type HistoryDirection = "desc" | "asc";

export async function fetchHistory(
  pagina: number,
  ordem: HistoryOrder,
  direcao: HistoryDirection,
): Promise<HistoryPage> {
  const dados = await apiFetch<unknown>(
    `/profile/history?pagina=${pagina}&ordem=${ordem}&direcao=${direcao}`,
  );
  return historyPageSchema.parse(dados);
}
