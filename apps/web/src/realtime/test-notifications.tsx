import type { AppNotification, NotificationList } from "@gamebug/shared";
import type { ReactNode } from "react";
import { NotificationsProvider } from "./NotificationsProvider";
import { ToastProvider, Toaster } from "./Toaster";

/** Notificação de teste (não lida), criada `minutosAtras` antes do `agora` do ME_QA. */
export function notificacao(
  n: number,
  over: Partial<AppNotification> = {},
  minutosAtras = 5,
): AppNotification {
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    tipo: "pedido_confirmado",
    titulo: `Pedido GB-${String(n).padStart(4, "0")} confirmado`,
    mensagem: "Seu pagamento foi aprovado.",
    link: `/pedidos/p${n}`,
    criada_em: new Date(Date.parse("2026-01-10T12:00:00.000Z") - minutosAtras * 60_000).toISOString(),
    lida: false,
    ...over,
  };
}

export function lista(itens: AppNotification[]): NotificationList {
  return { itens, nao_lidas: itens.filter((x) => !x.lida).length };
}

/** Os provedores do App (toasts e notificações), com o Toaster. */
export function ComNotificacoes({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <NotificationsProvider>
        {children}
        <Toaster />
      </NotificationsProvider>
    </ToastProvider>
  );
}
