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
import { useNavigate } from "react-router-dom";
import { apiFetch, apiPost, SESSION_EXPIRED_EVENT } from "@/api/client";
import { clearFlags, type PresentationFlags, saveFlags } from "@/presentation/flags";

export type AuthStatus = "carregando" | "logado" | "anonimo";

export interface AuthValue {
  readonly status: AuthStatus;
  readonly me: MeResponse | null;
  readonly login: (usuario: string, senha: string, seed?: string) => Promise<void>;
  readonly logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthValue | null>(null);

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth fora do AuthProvider");
  return value;
}

/** Sessão do site: carrega `/api/auth/me`, faz login e logout e reage à sessão expirada. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [status, setStatus] = useState<AuthStatus>("carregando");
  const statusRef = useRef(status);
  statusRef.current = status;

  const carregar = useCallback(async () => {
    try {
      const dados = await apiFetch<MeResponse>("/auth/me");
      setMe(dados);
      setStatus("logado");
    } catch {
      setMe(null);
      setStatus("anonimo");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  useEffect(() => {
    const expirou = () => {
      // Visitante sem login não "expira": só quem estava logado vai para o aviso.
      if (statusRef.current !== "logado") return;
      setMe(null);
      setStatus("anonimo");
      navigate("/login?expirou=1");
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, expirou);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expirou);
  }, [navigate]);

  const login = useCallback(
    async (usuario: string, senha: string, seed?: string) => {
      await apiPost("/auth/login", { usuario, senha, ...(seed ? { seed } : {}) });
      clearFlags();
      saveFlags(await apiFetch<PresentationFlags>("/session/flags"));
      await carregar();
    },
    [carregar],
  );

  const logout = useCallback(async () => {
    await apiPost("/auth/logout").catch(() => undefined);
    clearFlags();
    setMe(null);
    setStatus("anonimo");
    navigate("/login");
  }, [navigate]);

  const value = useMemo<AuthValue>(() => ({ status, me, login, logout }), [status, me, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
