import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { CartBadge } from "@/commerce/CartBadge";
import { Button } from "@/components/ui/button";
import { MOBILE_QUERY, useMediaQuery } from "@/hooks/useMediaQuery";
import { Avatar } from "@/profile/Avatar";
import { Bell } from "@/realtime/Bell";
import { currentAvatarVersion } from "@/profile/api";
import { t } from "@/i18n/pt-BR";
import { cn } from "@/lib/utils";

const links = [
  { to: "/", label: t.nav.inicio, end: true },
  { to: "/jogos", label: t.nav.jogos, end: false },
  { to: "/assinatura", label: t.nav.assinatura, end: false },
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

/** Área do usuário: logado, o nome, "Minha sessão" e "Sair"; sem login, "Entrar". */
function UserArea({ vertical }: { vertical: boolean }) {
  const { status, me, logout } = useAuth();
  if (status === "carregando") return null;
  if (status === "anonimo" || !me) {
    return (
      <Link
        to="/login"
        data-testid="header-entrar"
        className="block rounded-md bg-violet-600 px-3 py-2 text-sm font-medium text-white hover:bg-violet-500"
      >
        {t.auth.entrar}
      </Link>
    );
  }
  return (
    <div
      className={cn("flex gap-2 text-sm", vertical ? "flex-col" : "items-center")}
      aria-label={t.auth.menuUsuario}
    >
      <span className="flex items-center gap-2 px-3 py-2 text-slate-200">
        <Avatar
          nome={me.usuario.nome_exibicao}
          temAvatar={me.usuario.tem_avatar}
          versao={currentAvatarVersion()}
          tamanho={28}
        />
        <span data-testid="header-usuario">{me.usuario.nome_exibicao}</span>
      </span>
      <Link
        to="/perfil"
        data-testid="header-perfil"
        className="block rounded-md px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
      >
        {t.nav.perfil}
      </Link>
      <Link
        to="/lista-de-desejos"
        data-testid="header-lista-desejos"
        className="block rounded-md px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
      >
        {t.nav.listaDesejos}
      </Link>
      <Link
        to="/minha-sessao"
        data-testid="header-minha-sessao"
        className="block rounded-md px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
      >
        {t.auth.minhaSessao}
      </Link>
      <Link
        to="/pedidos"
        data-testid="header-pedidos"
        className="block rounded-md px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
      >
        {t.nav.pedidos}
      </Link>
      <Link
        to="/biblioteca"
        data-testid="header-biblioteca"
        className="block rounded-md px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
      >
        {t.nav.biblioteca}
      </Link>
      <Bell vertical={vertical} />
      <CartBadge />
      <Button type="button" variant="ghost" data-testid="header-sair" onClick={() => void logout()}>
        {t.auth.sair}
      </Button>
    </div>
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
          <div className="flex items-center gap-4">
            <nav aria-label={t.nav.principal}>
              <NavLinks vertical={false} />
            </nav>
            <UserArea vertical={false} />
          </div>
        )}
      </div>

      {isMobile && aberto && (
        <nav id="menu-principal" aria-label={t.nav.principal} className="border-t border-slate-800 px-4 py-2">
          <NavLinks vertical />
          <div className="mt-2 border-t border-slate-800 pt-2">
            <UserArea vertical />
          </div>
        </nav>
      )}
    </header>
  );
}
