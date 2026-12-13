import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { t } from "@/i18n/pt-BR";
import { useAdminAuth } from "./AdminAuthProvider";

/** Telas do admin: sem login, leva ao login do admin e volta depois. */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { status } = useAdminAuth();
  const location = useLocation();
  if (status === "carregando") {
    return (
      <p role="status" className="p-6 text-slate-400">
        {t.admin.carregando}
      </p>
    );
  }
  if (status === "anonimo") {
    const volta = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/admin/login?volta=${volta}`} replace />;
  }
  return <>{children}</>;
}
