import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { MOBILE_QUERY, useMediaQuery } from "@/hooks/useMediaQuery";
import { t } from "@/i18n/pt-BR";
import { cn } from "@/lib/utils";

const links = [
  { to: "/", label: t.nav.inicio, end: true },
  { to: "/docs", label: t.nav.documentacao, end: false },
] as const;

function NavLinks({ vertical }: { vertical: boolean }) {
  return (
    <ul className={cn("flex gap-1", vertical ? "flex-col" : "items-center")}>
      {links.map((l) => (
        <li key={l.to}>
          <NavLink
            to={l.to}
            end={l.end}
            className={({ isActive }) =>
              cn(
                "block rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-slate-800 hover:text-white",
                isActive ? "text-white" : "text-slate-300",
              )
            }
          >
            {l.label}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

export function Header() {
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const [aberto, setAberto] = useState(false);
  const location = useLocation();

  // Fecha o menu do celular ao navegar.
  useEffect(() => setAberto(false), [location.pathname]);

  return (
    <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link to="/" className="text-xl font-bold tracking-tight text-white">
          <span aria-hidden="true" className="mr-2 text-violet-400">
            ◆
          </span>
          {t.app.nome}
        </Link>

        {isMobile ? (
          <Button
            variant="ghost"
            size="icon"
            aria-expanded={aberto}
            aria-controls="menu-principal"
            aria-label={aberto ? t.nav.fecharMenu : t.nav.abrirMenu}
            onClick={() => setAberto((v) => !v)}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor">
              {aberto ? (
                <path strokeWidth="2" strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
              ) : (
                <path strokeWidth="2" strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </Button>
        ) : (
          <nav aria-label={t.nav.principal}>
            <NavLinks vertical={false} />
          </nav>
        )}
      </div>

      {isMobile && aberto && (
        <nav id="menu-principal" aria-label={t.nav.principal} className="border-t border-slate-800 px-4 py-2">
          <NavLinks vertical />
        </nav>
      )}
    </header>
  );
}
