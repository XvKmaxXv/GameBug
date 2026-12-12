import type { NotificationList } from "@gamebug/shared";
import { apiFetch, apiPost } from "@/api/client";

/** Chave das notificações no cache: o canal e as ações gravam aqui. */
export const NOTIFICATIONS_KEY = ["notificacoes"] as const;

/** Canal em tempo real (Server-Sent Events), na mesma origem, com o cookie da sessão. */
export const STREAM_URL = "/api/notifications/stream";

export const fetchNotifications = () => apiFetch<NotificationList>("/notifications");
export const readNotification = (id: string) =>
  apiPost<void>(`/notifications/${encodeURIComponent(id)}/read`);
export const readAllNotifications = () => apiPost<void>("/notifications/read-all");
