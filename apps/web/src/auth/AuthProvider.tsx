import type { MeResponse } from "@gamebug/shared";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ApiError, apiFetch, apiPost, SESSION_EXPIRED_EVENT } from "@/api/client";
import {
  clearFlags,
  expiryNotified,
  loadFlags,
  markExpiryNotified,
  type PresentationFlags,
  saveFlags,
} from "@/presentation/flags";

export type AuthStatus = "carregando" | "logado" | "anonimo";
export type SessionEndReason = "saiu" | "expirou";

export interface AuthValue {
  readonly status: AuthStatus;
  readonly me: MeResponse | null;
  /**
   * Por que a sessão acabou: "saiu" (botão Sair: login sem guardar a volta) ou "expirou"
   * (login com o aviso de sessão expirada). As páginas protegidas respeitam o motivo.
   */
  readonly motivo?: SessionEndReason | null;
  readonly login: (usuario: string, senha: string, seed?: string) => Promise<void>;
  readonly logout: () => Promise<void>;
  /** Lê `/api/auth/me` de novo (nome de exibição e foto mudam no perfil). */
  readonly recarregar?: () => Promise<void>;
}

export const AuthContext = createContext<AuthValue | null>(null);

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth fora do AuthProvider");
  return value;
}

/**
 * Páginas de quem está entrando (login, cadastro, senha, confirmação): abertas com as flags de uma sessão
 * que morreu antes desta visita, não mostram o aviso de expiração.
 */
const PAGINAS_DE_ENTRADA = ["/login", "/cadastro", "/confirmar", "/esqueci-senha", "/redefinir-senha"];

/** Sessão do site: carrega `/api/auth/me`, faz login e logout e reage à sessão expirada. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [status, setStatus] = useState<AuthStatus>("carregando");
  const [motivo, setMotivo] = useState<SessionEndReason | null>(null);
  const statusRef = useRef(status);
  statusRef.current = status;
  const location = useLocation();
  const rotaRef = useRef(`${location.pathname}${location.search}`);
  rotaRef.current = `${location.pathname}${location.search}`;

  const carregar = useCallback(async () => {
    try {
      const dados = await apiFetch<MeResponse>("/auth/me");
      // Sessão aberta pela API (só os cookies, sem login pela tela): busca as flags de apresentação.
      if (!loadFlags()) {
        await apiFetch<PresentationFlags>("/session/flags")
          .then(saveFlags)
          .catch(() => undefined);
      }
      setMe(dados);
      setStatus("logado");
    } catch (e) {
      // Quem já estava logado só sai com um 401: sem resposta ou com 5xx, a sessão pode estar viva.
      if (statusRef.current === "logado" && !(e instanceof ApiError && e.status === 401)) return;
      setMe(null);
      setStatus("anonimo");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    const expirou = () => {
      // Visitante sem login não "expira": só vai para o aviso quem estava logado — inclusive ao recarregar
      // a página (ou abrir com um storage_state) com a sessão vencida: as flags só existem depois de um login.
      // O aviso aparece uma vez por sessão morta; depois disso, a pessoa navega como visitante nas páginas
      // abertas. As flags ficam guardadas, porque o aviso (e as variações dele) ainda dependem delas.
      const rota = rotaRef.current;
      const sessaoAnterior = statusRef.current === "carregando" && loadFlags() !== null && !expiryNotified();
      // Quem abre /login com as flags de uma sessão que morreu antes desta visita (navegador fechado, os
      // cookies são de sessão) está indo entrar: não houve sessão viva aqui, então não há aviso. A sessão
      // morta conta como avisada, para o aviso não aparecer depois numa página aberta.
      if (sessaoAnterior && PAGINAS_DE_ENTRADA.includes(rota.split("?")[0] ?? "")) {
        markExpiryNotified();
        return;
      }
      const estavaLogado = statusRef.current === "logado" || sessaoAnterior;
      if (!estavaLogado) return;
      markExpiryNotified();
      setMotivo("expirou");
      setMe(null);
      setStatus("anonimo");
      void navigate(
        rota.startsWith("/login") ? "/login?expirou=1" : `/login?expirou=1&volta=${encodeURIComponent(rota)}`,
      );
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, expirou);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expirou);
  }, [navigate]);

  const login = useCallback(
    async (usuario: string, senha: string, seed?: string) => {
      await apiPost("/auth/login", { usuario, senha, ...(seed ? { seed } : {}) });
      clearFlags();
      saveFlags(await apiFetch<PresentationFlags>("/session/flags"));
      setMotivo(null);
      await carregar();
    },
    [carregar],
  );

  const logout = useCallback(async () => {
    await apiPost("/auth/logout").catch(() => undefined);
    clearFlags();
    setMotivo("saiu");
    setMe(null);
    setStatus("anonimo");
    void navigate("/login");
  }, [navigate]);

  const value = useMemo<AuthValue>(
    () => ({ status, me, motivo, login, logout, recarregar: carregar }),
    [status, me, motivo, login, logout, carregar],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
