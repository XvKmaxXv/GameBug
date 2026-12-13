import type { AdminMe } from "@gamebug/shared";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ADMIN_EXPIRED_EVENT, adminFetch, adminPost } from "./api";

export type AdminAuthStatus = "carregando" | "logado" | "anonimo";

export interface AdminAuthValue {
  readonly status: AdminAuthStatus;
  readonly me: AdminMe | null;
  readonly entrar: (usuario: string, senha: string) => Promise<void>;
  readonly sair: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthValue | null>(null);

export function useAdminAuth(): AdminAuthValue {
  const value = useContext(AdminAuthContext);
  if (!value) throw new Error("useAdminAuth fora do AdminAuthProvider");
  return value;
}

/** Login do admin: lê `/api/admin/me` ao montar, entra, sai e vira anônimo quando o login vence. */
export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AdminAuthStatus>("carregando");
  const [me, setMe] = useState<AdminMe | null>(null);

  const anonimo = useCallback(() => {
    setMe(null);
    setStatus("anonimo");
  }, []);

  useEffect(() => {
    let ativo = true;
    adminFetch<AdminMe>("/me")
      .then((dados) => {
        if (!ativo) return;
        setMe(dados);
        setStatus("logado");
      })
      .catch(() => {
        if (ativo) anonimo();
      });
    return () => {
      ativo = false;
    };
  }, [anonimo]);

  useEffect(() => {
    window.addEventListener(ADMIN_EXPIRED_EVENT, anonimo);
    return () => window.removeEventListener(ADMIN_EXPIRED_EVENT, anonimo);
  }, [anonimo]);

  const entrar = useCallback(async (usuario: string, senha: string) => {
    const dados = await adminPost<AdminMe>("/login", { usuario, senha });
    setMe(dados);
    setStatus("logado");
  }, []);

  const sair = useCallback(async () => {
    try {
      await adminPost<void>("/logout");
    } finally {
      anonimo();
    }
  }, [anonimo]);

  const value = useMemo(() => ({ status, me, entrar, sair }), [status, me, entrar, sair]);
  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}
