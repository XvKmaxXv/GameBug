import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { t } from "@/i18n/pt-BR";
import { useAuth } from "./AuthProvider";

/** Páginas que exigem login: sem sessão, leva ao login e volta depois. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, motivo } = useAuth();
  const location = useLocation();
  if (status === "carregando") {
    return (
      <p role="status" className="text-slate-400">
        {t.auth.carregando}
      </p>
    );
  }
  if (status === "anonimo" && motivo === "saiu") return <Navigate to="/login" replace />;
  if (status === "anonimo") {
    const volta = encodeURIComponent(`${location.pathname}${location.search}`);
    const aviso = motivo === "expirou" ? "expirou=1&" : "";
    return <Navigate to={`/login?${aviso}volta=${volta}`} replace />;
  }
  return <>{children}</>;
}
