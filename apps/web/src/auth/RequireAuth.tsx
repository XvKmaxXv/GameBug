import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { t } from "@/i18n/pt-BR";
import { useAuth } from "./AuthProvider";

/** Páginas que exigem login: sem sessão, leva ao login e volta depois. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === "carregando") {
    return (
      <p role="status" className="text-slate-400">
        {t.auth.carregando}
      </p>
    );
  }
  if (status === "anonimo") {
    const volta = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/login?volta=${volta}`} replace />;
  }
  return <>{children}</>;
}
