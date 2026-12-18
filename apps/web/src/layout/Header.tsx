import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "@/auth/AuthProvider";
import { CartBadge } from "@/commerce/CartBadge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MOBILE_QUERY, useMediaQuery } from "@/hooks/useMediaQuery";
import { Avatar } from "@/profile/Avatar";
import { Bell } from "@/realtime/Bell";
import { currentAvatarVersion } from "@/profile/api";
import { t } from "@/i18n/pt-BR";
import { cn } from "@/lib/utils";

const linksBase = [
  { to: "/", label: t.nav.inicio, end: true, testid: undefined },
  { to: "/jogos", label: t.nav.jogos, end: false, testid: undefined },
  { to: "/biblioteca", label: t.nav.biblioteca, end: false, testid: "header-biblioteca", logado: true },
  { to: "/assinatura", label: t.nav.assinatura, end: false, testid: undefined },
  { to: "/docs", label: t.nav.documentacao, end: false, testid: undefined },
] as const;

const itensConta = [
  { to: "/perfil", label: t.nav.perfil, testid: "header-perfil" },
  { to: "/pedidos", label: t.nav.pedidos, testid: "header-pedidos" },
  { to: "/lista-de-desejos", label: t.nav.listaDesejos, testid: "header-lista-desejos" },
  { to: "/minha-sessao", label: t.auth.minhaSessao, testid: "header-minha-sessao" },
] as const;

function NavLinks({ vertical, logado }: { vertical: boolean; logado: boolean }) {
  return (
    <ul className={cn("flex gap-1", vertical ? "flex-col" : "items-center")}>
      {linksBase
        .filter((l) => logado || !("logado" in l))
        .map((l) => (
          <li key={l.to}>
            <NavLink
              to={l.to}
              end={l.end}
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
  );
}

const linkEntrar =
  "block rounded-md bg-violet-600 px-3 py-2 text-sm font-medium text-white hover:bg-violet-500";
const linkConta = "block rounded-md px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white";

/** Área do usuário. Desktop: sino, carrinho e o avatar com o menu da conta. Celular: tudo direto, sem submenu. */
function UserArea({ vertical }: { vertical: boolean }) {
  const { status, me, logout } = useAuth();
  if (status === "carregando") return null;
  if (status === "anonimo" || !me) {
    return (
      <Link to="/login" data-testid="header-entrar" className={linkEntrar}>
        {t.auth.entrar}
      </Link>
    );
  }
  const nome = me.usuario.nome_exibicao;
  const avatar = (
    <Avatar nome={nome} temAvatar={me.usuario.tem_avatar} versao={currentAvatarVersion()} tamanho={28} />
  );
  if (vertical) {
    return (
      <div role="group" className="flex flex-col gap-2 text-sm" aria-label={t.auth.menuUsuario}>
        <Bell vertical />
        <CartBadge />
        <span className="flex items-center gap-2 px-3 py-2 text-slate-200">
          {avatar}
          <span data-testid="header-usuario">{nome}</span>
        </span>
        {itensConta.map((i) => (
          <Link key={i.to} to={i.to} data-testid={i.testid} className={linkConta}>
            {i.label}
          </Link>
        ))}
        <Button type="button" variant="ghost" data-testid="header-sair" onClick={() => void logout()}>
          {t.auth.sair}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 text-sm">
      <Bell vertical={false} />
      <CartBadge />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-testid="header-menu-conta"
            aria-label={t.nav.menuConta}
            className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
          >
            {avatar}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>
            <span data-testid="header-usuario" className="block">
              {nome}
            </span>
            <span className="block text-xs font-normal text-slate-400">{me.usuario.login}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {itensConta.map((i) => (
            <DropdownMenuItem key={i.to} asChild>
              <Link to={i.to} data-testid={i.testid}>
                {i.label}
              </Link>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem data-testid="header-sair" onSelect={() => void logout()}>
            {t.auth.sair}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function Header() {
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const [aberto, setAberto] = useState(false);
  const location = useLocation();
  const { status } = useAuth();
  const logado = status === "logado";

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
            aria-controls={aberto ? "menu-principal" : undefined}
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
              <NavLinks vertical={false} logado={logado} />
            </nav>
            <UserArea vertical={false} />
          </div>
        )}
      </div>

      {isMobile && aberto && (
        <nav id="menu-principal" aria-label={t.nav.principal} className="border-t border-slate-800 px-4 py-2">
          <NavLinks vertical logado={logado} />
          <div className="mt-2 border-t border-slate-800 pt-2">
            <UserArea vertical />
          </div>
        </nav>
      )}
    </header>
  );
}
