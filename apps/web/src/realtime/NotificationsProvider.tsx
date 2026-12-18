import type { AppNotification, IncidentEvent, NotificationList } from "@gamebug/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { REPLAY_ALL } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";
import {
  fetchNotifications,
  NOTIFICATIONS_KEY,
  readAllNotifications,
  readNotification,
  STREAM_URL,
} from "./api";
import { useToasts } from "./Toaster";
import { useEventStream } from "./useEventStream";

/** Tamanho da listagem da API: o cache não guarda mais que isso. */
const LIMITE_API = 50;

export interface NotificationsValue {
  /** Listagem da sessão (undefined enquanto carrega ou sem login). */
  readonly lista: NotificationList | undefined;
  readonly marcarLida: (id: string) => void;
  readonly marcarTodas: () => void;
}

export const NotificationsContext = createContext<NotificationsValue | null>(null);
const IncidentEventsContext = createContext<IncidentEvent | null>(null);

export function useNotifications(): NotificationsValue {
  const value = useContext(NotificationsContext);
  if (!value) throw new Error("useNotifications fora do NotificationsProvider");
  return value;
}

/** O último evento `incidente` recebido pelo canal nesta sessão (null antes do primeiro). */
export function useIncidentEvents(): IncidentEvent | null {
  return useContext(IncidentEventsContext);
}

/** Põe na listagem uma notificação que chegou ao vivo (a mais nova vai para o topo). */
function incluir(lista: NotificationList, n: AppNotification): NotificationList {
  const antiga = lista.itens.find((x) => x.id === n.id);
  const naoLidas = lista.nao_lidas + (n.lida ? 0 : 1) - (antiga && !antiga.lida ? 1 : 0);
  return {
    itens: [n, ...lista.itens.filter((x) => x.id !== n.id)].slice(0, LIMITE_API),
    nao_lidas: Math.max(0, naoLidas),
  };
}

function marcar(lista: NotificationList | undefined, id: string | null): NotificationList | undefined {
  if (!lista) return lista;
  let desmarcadas = 0;
  const itens = lista.itens.map((x) => {
    if (x.lida || (id !== null && x.id !== id)) return x;
    desmarcadas += 1;
    return { ...x, lida: true };
  });
  return { itens, nao_lidas: id === null ? 0 : Math.max(0, lista.nao_lidas - desmarcadas) };
}

/**
 * Notificações da sessão (só com login): a listagem, o canal em tempo real e os toasts das que chegam ao vivo.
 * Fica dentro do `AuthProvider` e do `ToastProvider`.
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { status, me } = useAuth();
  const sessao = status === "logado" && me ? me.sessao.id : null;
  const client = useQueryClient();
  const { toast } = useToasts();
  const repetir = useVariant(REPLAY_ALL);
  const [incidente, setIncidente] = useState<IncidentEvent | null>(null);
  /** Ids que já viraram toast nesta sessão: a reconexão não repete. */
  const mostradas = useRef(new Set<string>());

  const consulta = useQuery({
    queryKey: NOTIFICATIONS_KEY,
    queryFn: fetchNotifications,
    enabled: sessao !== null,
  });

  // Troca de sessão (login com outro usuário, saída, expiração): esquece o que era da anterior. De uma
  // sessão direto para outra, a listagem volta ao estado inicial e é relida já com a nova.
  const sessaoAnterior = useRef(sessao);
  useEffect(() => {
    if (sessaoAnterior.current === sessao) return;
    const anterior = sessaoAnterior.current;
    sessaoAnterior.current = sessao;
    mostradas.current = new Set();
    setIncidente(null);
    if (sessao === null) client.removeQueries({ queryKey: NOTIFICATIONS_KEY });
    else if (anterior !== null) void client.resetQueries({ queryKey: NOTIFICATIONS_KEY });
  }, [client, sessao]);

  const mostrar = (n: AppNotification) => {
    mostradas.current.add(n.id);
    toast({ titulo: n.titulo, mensagem: n.mensagem, urgente: n.tipo === "manutencao_programada" });
  };

  useEventStream(sessao ? STREAM_URL : null, sessao, {
    onOpen: (reconexao) => {
      if (!reconexao) return;
      // Reconexão: relista, para o contador ficar certo. O que nasceu com o canal fechado vira toast: sem um
      // evento antes, a reabertura não tem `?ultimo=` e o servidor não reenvia nada.
      const conhecidas = new Set(
        client.getQueryData<NotificationList>(NOTIFICATIONS_KEY)?.itens.map((x) => x.id) ?? [],
      );
      void client
        .fetchQuery({ queryKey: NOTIFICATIONS_KEY, queryFn: fetchNotifications })
        .then((lista) => {
          // Variação de apresentação: a reconexão mostra de novo todas as não lidas.
          if (repetir) {
            lista.itens.filter((x) => !x.lida).forEach(mostrar);
            return;
          }
          // A lista vem da mais nova para a mais antiga; os toasts saem na ordem em que chegaram.
          lista.itens
            .filter((x) => !x.lida && !conhecidas.has(x.id) && !mostradas.current.has(x.id))
            .reverse()
            .forEach(mostrar);
        })
        .catch(() => undefined);
    },
    onNotificacao: (n) => {
      if (client.getQueryData(NOTIFICATIONS_KEY)) {
        client.setQueryData<NotificationList>(NOTIFICATIONS_KEY, (lista) => lista && incluir(lista, n));
      } else {
        void client.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
      }
      if (!n.lida && !mostradas.current.has(n.id)) mostrar(n);
    },
    onIncidente: setIncidente,
  });

  const lida = useMutation({
    mutationFn: readNotification,
    onMutate: (id) => client.setQueryData<NotificationList>(NOTIFICATIONS_KEY, (l) => marcar(l, id)),
    onError: () => client.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  });
  const todas = useMutation({
    mutationFn: readAllNotifications,
    onMutate: () => client.setQueryData<NotificationList>(NOTIFICATIONS_KEY, (l) => marcar(l, null)),
    onError: () => client.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  });
  const marcarLida = lida.mutate;
  const marcarTodas = todas.mutate;

  const value = useMemo<NotificationsValue>(
    () => ({
      lista: sessao ? consulta.data : undefined,
      marcarLida: (id) => marcarLida(id),
      marcarTodas: () => marcarTodas(),
    }),
    [sessao, consulta.data, marcarLida, marcarTodas],
  );

  return (
    <NotificationsContext.Provider value={value}>
      <IncidentEventsContext.Provider value={incidente}>{children}</IncidentEventsContext.Provider>
    </NotificationsContext.Provider>
  );
}
