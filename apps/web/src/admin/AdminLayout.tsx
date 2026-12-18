import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { MOBILE_QUERY, useMediaQuery } from "@/hooks/useMediaQuery";
import { t } from "@/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { useAdminAuth } from "./AdminAuthProvider";

const links = [
  { to: "/admin/sessoes", label: t.admin.links.sessoes, testid: "admin-nav-sessoes" },
  { to: "/admin/bugs", label: t.admin.links.bugs, testid: "admin-nav-bugs" },
  { to: "/admin/pacotes", label: t.admin.links.pacotes, testid: "admin-nav-pacotes" },
  { to: "/admin/usuarios", label: t.admin.links.usuarios, testid: "admin-nav-usuarios" },
  { to: "/admin/telas", label: t.admin.links.telas, testid: "admin-nav-telas" },
  { to: "/admin/banco", label: t.admin.links.banco, testid: "admin-nav-banco" },
] as const;

const NAV_ID = "admin-navegacao";

/** Layout do admin: barra lateral (no celular, atrás do botão "Menu"), sem cabeçalho nem rodapé do site. */
export function AdminLayout() {
  const { sair } = useAdminAuth();
  const navigate = useNavigate();
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const [aberto, setAberto] = useState(false);
  const location = useLocation();

  // Fecha o menu do celular ao navegar.
  useEffect(() => setAberto(false), [location.pathname]);

  const sairDoAdmin = async () => {
    let aviso: string | undefined;
    try {
      await sair();
    } catch {
      // O navegador já esqueceu o login, mas o servidor pode não ter revogado: o admin precisa saber.
      aviso = t.admin.sairFalhou;
    }
    void navigate("/admin/login", { replace: true, state: aviso ? { aviso } : undefined });
  };

  const navegacao = (
    <nav
      id={NAV_ID}
      aria-label={t.admin.navegacao}
      data-testid="admin-nav"
      className={cn(
        "flex flex-col gap-4 bg-slate-950 p-4",
        isMobile ? "border-b border-slate-800" : "min-h-screen w-56 shrink-0 border-r border-slate-800",
      )}
    >
      {!isMobile && <p className="px-3 text-lg font-bold text-white">{t.admin.nome}</p>}
      <ul className="flex flex-col gap-1">
        {links.map((l) => (
          <li key={l.to}>
            <NavLink
              to={l.to}
              data-testid={l.testid}
              className={({ isActive }) =>
                cn(
                  "block rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-slate-800 hover:text-white",
                  isActive ? "bg-slate-800 text-white" : "text-slate-300",
                )
              }
            >
              {l.label}
            </NavLink>
          </li>
        ))}
      </ul>
      <Button
        type="button"
        variant="ghost"
        data-testid="admin-sair"
        className="justify-start"
        onClick={() => void sairDoAdmin()}
      >
        {t.admin.sair}
      </Button>
    </nav>
  );

  return (
    <div className={cn("flex min-h-screen bg-slate-900 text-slate-100", isMobile && "flex-col")}>
      {isMobile ? (
        <div>
          <div className="flex h-14 items-center justify-between border-b border-slate-800 bg-slate-950 px-4">
            <p className="text-lg font-bold text-white">{t.admin.nome}</p>
            <Button
              type="button"
              variant="ghost"
              data-testid="admin-menu-botao"
              aria-expanded={aberto}
              aria-controls={NAV_ID}
              onClick={() => setAberto((v) => !v)}
            >
              {t.admin.menu}
            </Button>
          </div>
          {aberto && navegacao}
        </div>
      ) : (
        navegacao
      )}
      <main className="min-w-0 flex-1 px-4 py-8 md:px-8">
        <Outlet />
      </main>
    </div>
  );
}
