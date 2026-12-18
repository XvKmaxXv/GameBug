import type { AppNotification, MeResponse } from "@gamebug/shared";
import { useContext, useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiFetch } from "@/api/client";
import { useAuth } from "@/auth/AuthProvider";
import { t } from "@/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { LIVE_OFF } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";
import { NotificationsContext } from "./NotificationsProvider";

/** Itens no painel: as mais novas. */
const NO_PAINEL = 20;

/** Relógio da sessão: o `agora` lido do servidor, andando com a hora real desde a leitura. */
interface Relogio {
  readonly agora: number;
  readonly lidoEm: number;
}

function minutosDesde(relogio: Relogio | null, criadaEm: string): number {
  if (!relogio) return 0;
  const agora = relogio.agora + (Date.now() - relogio.lidoEm);
  return Math.max(0, Math.floor((agora - Date.parse(criadaEm)) / 60_000));
}

/** Sino do cabeçalho: contador de não lidas e o painel com as 20 mais novas. Fora do provider, nada. */
export function Bell({ vertical = false }: { vertical?: boolean }) {
  const contexto = useContext(NotificationsContext);
  const { me } = useAuth();
  const navigate = useNavigate();
  const semTextoAcessivel = useVariant(LIVE_OFF);
  const [aberto, setAberto] = useState(false);
  const [relogio, setRelogio] = useState<Relogio | null>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const idContador = useId();

  const agoraDoMe = me?.sessao.agora;
  useEffect(() => {
    if (agoraDoMe) setRelogio({ agora: Date.parse(agoraDoMe), lidoEm: Date.now() });
  }, [agoraDoMe]);

  const fechar = () => {
    setAberto(false);
    botao.current?.focus();
  };
  const fecharRef = useRef(fechar);
  fecharRef.current = fechar;

  useEffect(() => {
    if (!aberto) return;
    painel.current?.focus();
    // O relógio da sessão pode ter avançado desde o login: relê o `agora` ao abrir.
    let ativo = true;
    void apiFetch<MeResponse>("/auth/me")
      .then((m) => ativo && setRelogio({ agora: Date.parse(m.sessao.agora), lidoEm: Date.now() }))
      .catch(() => undefined);
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Esc dentro de outro diálogo (cancelamento, calendário...) é dele: o painel do sino continua aberto.
      const dialogo = e.target instanceof Element ? e.target.closest('[role="dialog"]') : null;
      if (dialogo && !area.current?.contains(dialogo)) return;
      fecharRef.current();
    };
    const clique = (e: MouseEvent) => {
      if (!area.current || area.current.contains(e.target as Node)) return;
      setAberto(false);
      // Depois do clique o navegador move o foco: volta ao sino, a não ser que tenha ido para outro controle.
      setTimeout(() => {
        const foco = document.activeElement;
        if (!foco || foco === document.body) botao.current?.focus();
      });
    };
    document.addEventListener("keydown", tecla);
    document.addEventListener("mousedown", clique);
    return () => {
      ativo = false;
      document.removeEventListener("keydown", tecla);
      document.removeEventListener("mousedown", clique);
    };
  }, [aberto]);

  if (!contexto) return null;
  const { lista, marcarLida, marcarTodas } = contexto;
  const naoLidas = lista?.nao_lidas ?? 0;
  const itens = (lista?.itens ?? []).slice(0, NO_PAINEL);

  const abrirNotificacao = (n: AppNotification) => {
    if (!n.lida) marcarLida(n.id);
    fechar();
    if (n.link) void navigate(n.link);
  };

  return (
    <div ref={area} className={cn("relative", vertical && "w-full")}>
      <button
        ref={botao}
        type="button"
        data-testid="header-notificacoes"
        aria-label={t.notificacoes.titulo}
        aria-expanded={aberto}
        aria-describedby={naoLidas > 0 && !semTextoAcessivel ? idContador : undefined}
        onClick={() => (aberto ? fechar() : setAberto(true))}
        className="flex items-center gap-1 rounded-md px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor">
          <path
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0"
          />
        </svg>
        {naoLidas > 0 && (
          <span
            data-testid="notificacoes-contador"
            aria-hidden="true"
            className="rounded-full bg-violet-600 px-1.5 text-xs font-semibold text-white"
          >
            {naoLidas > 9 ? "9+" : naoLidas}
          </span>
        )}
      </button>
      {naoLidas > 0 && !semTextoAcessivel && (
        <span id={idContador} className="sr-only">
          {t.notificacoes.naoLidas(naoLidas)}
        </span>
      )}

      {aberto && (
        <div
          ref={painel}
          role="dialog"
          aria-label={t.notificacoes.titulo}
          data-testid="notificacoes-painel"
          tabIndex={-1}
          className={cn(
            "z-40 rounded-lg border border-slate-700 bg-slate-900 p-2 text-sm shadow-xl outline-none",
            vertical ? "mt-2 w-full" : "absolute top-full right-0 mt-2 w-80",
          )}
        >
          <div className="flex items-center justify-between gap-2 px-2 py-1">
            <h2 className="font-semibold text-white">{t.notificacoes.titulo}</h2>
            {itens.length > 0 && (
              <button
                type="button"
                data-testid="notificacoes-marcar-todas"
                onClick={() => marcarTodas()}
                className="rounded px-2 py-1 text-xs text-violet-300 hover:bg-slate-800 hover:text-violet-200"
              >
                {t.notificacoes.marcarTodas}
              </button>
            )}
          </div>
          {itens.length === 0 ? (
            <p className="px-2 py-4 text-slate-400">{t.notificacoes.vazio}</p>
          ) : (
            <ul className="max-h-96 overflow-y-auto">
              {itens.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    data-testid="notificacao-item"
                    onClick={() => abrirNotificacao(n)}
                    className={cn(
                      "block w-full rounded-md border-l-2 px-2 py-2 text-left hover:bg-slate-800",
                      n.lida
                        ? "border-transparent text-slate-400"
                        : "border-violet-400 bg-slate-800/60 text-slate-100",
                    )}
                  >
                    <span className={cn("block", n.lida ? "font-medium" : "font-semibold text-white")}>
                      {n.titulo}
                    </span>
                    <span className="mt-0.5 block">{n.mensagem}</span>
                    <span className="mt-1 block text-xs text-slate-500">
                      {t.notificacoes.ha(minutosDesde(relogio, n.criada_em))}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
