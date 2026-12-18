import { addDays, brasiliaDay, formatDayBr, type Cart, type GameDetail } from "@gamebug/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { fieldErrors, errorMessage } from "@/api/errors";
import { formatBRL } from "@/catalog/Price";
import { DateField } from "@/components/DateField";
import { Button } from "@/components/ui/button";
import { RetryButton } from "@/incidents/RetryButton";
import { SlowHint } from "@/incidents/SlowHint";
import { useRetry } from "@/incidents/useRetry";
import { t } from "@/i18n/pt-BR";
import { DAYS_OPEN } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";
import { CART_KEY } from "./api";
import { useCart } from "./useCart";

const PERIODOS = [3, 7, 14] as const;
const LIMITE_INICIO = 30;

const preco = (jogo: GameDetail, dias: (typeof PERIODOS)[number]) => jogo.aluguel[`dias_${dias}` as const];

/** Painel "Alugar" do detalhe: período, início (com calendário), vencimento e o botão do carrinho; ou só a renovação. */
export function RentPanel({ jogo }: { jogo: GameDetail }) {
  const carrinho = useCart();
  const hoje = carrinho.data ? brasiliaDay(new Date(carrinho.data.agora)) : null;
  if (!hoje) return <p role="status">{t.aluguel.carregando}</p>;
  return <Corpo jogo={jogo} hoje={hoje} />;
}

function Corpo({ jogo, hoje }: { jogo: GameDetail; hoje: string }) {
  const carrinho = useCart();
  const passadoAberto = useVariant(DAYS_OPEN);
  const idPeriodo = useId();
  const atual = jogo.aluguel_atual;
  const [dias, setDias] = useState<number | null>(null);
  const [inicio, setInicio] = useState(hoje);
  const [tentou, setTentou] = useState(false);
  const [mexeuData, setMexeuData] = useState(false);
  const [saiuData, setSaiuData] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [adicionado, setAdicionado] = useState(false);
  const [servPeriodo, setServPeriodo] = useState<string>();
  const [servInicio, setServInicio] = useState<string>();
  const [geral, setGeral] = useState<string>();
  const client = useQueryClient();
  const retry = useRetry();
  const enviarAtual = useRef<() => Promise<void>>(async () => {});

  const max = addDays(hoje, LIMITE_INICIO);
  let erroInicio: string | undefined;
  if (inicio === "") erroInicio = t.aluguel.erroData;
  else if (inicio < hoje && !passadoAberto) erroInicio = t.aluguel.erroPassado;
  else if (inicio > max) erroInicio = t.aluguel.erroLimite;
  const erroPeriodo = dias === null ? t.aluguel.erroPeriodo : undefined;

  const mostrarPeriodo = (tentou ? erroPeriodo : undefined) ?? servPeriodo;
  // Data incompleta só é erro ao sair do campo ou ao enviar, e volta a sumir quando se digita de novo
  // (senão ele piscaria a cada edição); completa, o erro aparece na hora.
  const aparece = inicio === "" ? saiuData : tentou || mexeuData;
  const mostrarInicio = (aparece && erroInicio) || servInicio || undefined;

  const enviar = async (): Promise<void> => {
    setTentou(true);
    setSaiuData(true);
    setServPeriodo(undefined);
    setServInicio(undefined);
    setGeral(undefined);
    retry.limpar();
    if (erroPeriodo || (!atual && erroInicio)) return;
    if (dias === null) return;
    setEnviando(true);
    try {
      if (atual) await carrinho.renovar(atual.id, dias);
      else await carrinho.alugar(jogo.id, dias, inicio);
      setAdicionado(true);
    } catch (e) {
      const campos = fieldErrors(e);
      setServPeriodo(campos["dias"]);
      setServInicio(campos["inicio"]);
      if (!campos["dias"] && !campos["inicio"]) {
        setGeral(errorMessage(e));
        // Relido o carrinho, o aluguel (ou a renovação) que já entrou não é adicionado de novo.
        retry.falhou(e, async () => {
          const atual = client.getQueryData<Cart>(CART_KEY);
          if (atual?.itens.some((i) => i.jogo_id === jogo.id)) setAdicionado(true);
          // O envio da renderização atual: período e início como estão na hora do clique.
          else await enviarAtual.current();
        });
      }
    } finally {
      setEnviando(false);
    }
  };

  enviarAtual.current = enviar;

  if (adicionado) {
    return (
      <section aria-label={t.aluguel.titulo(jogo.nome)} className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-white">{t.aluguel.titulo(jogo.nome)}</h2>
        <p role="status" className="flex items-center gap-2 text-sm text-emerald-300">
          {t.detalhe.adicionado}
          <Link to="/carrinho" className="font-medium text-violet-300 underline hover:text-violet-200">
            {t.detalhe.verCarrinho}
          </Link>
        </p>
      </section>
    );
  }

  const venceEm = !atual && dias !== null && !erroInicio ? addDays(inicio, dias) : null;
  const ultimoDia = atual ? addDays(brasiliaDay(new Date(atual.vence_em)), -1) : null;

  return (
    <section aria-label={t.aluguel.titulo(jogo.nome)} className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold text-white">{t.aluguel.titulo(jogo.nome)}</h2>
      {ultimoDia && <p className="text-sm text-slate-200">{t.aluguel.alugadoAte(formatDayBr(ultimoDia))}</p>}

      <div className="flex flex-col gap-1">
        <span id={idPeriodo} className="text-sm font-medium">
          {t.aluguel.periodo}
        </span>
        <div
          role="radiogroup"
          aria-labelledby={idPeriodo}
          aria-describedby={mostrarPeriodo ? `${idPeriodo}-erro` : undefined}
          className="flex flex-col gap-1"
        >
          {PERIODOS.map((n) => (
            <label key={n} className="flex items-center gap-2 text-sm text-slate-100">
              <input
                type="radio"
                name={`periodo-${idPeriodo}`}
                value={n}
                checked={dias === n}
                onChange={() => setDias(n)}
                className="accent-violet-500"
              />
              {`${t.detalhe.dias(n)} — ${formatBRL(preco(jogo, n))}`}
            </label>
          ))}
        </div>
        {mostrarPeriodo && (
          <p id={`${idPeriodo}-erro`} role="alert" className="text-sm text-red-300">
            {mostrarPeriodo}
          </p>
        )}
      </div>

      {!atual && (
        <>
          <DateField
            label={t.aluguel.inicio}
            value={inicio}
            onChange={(v) => {
              setInicio(v);
              setMexeuData(true);
              setSaiuData(false);
              setServInicio(undefined);
            }}
            onBlur={() => setSaiuData(true)}
            min={hoje}
            max={max}
            error={mostrarInicio}
          />
          {venceEm && <p className="text-sm text-slate-200">{t.aluguel.vence(formatDayBr(venceEm))}</p>}
        </>
      )}

      {geral && (
        <p role="alert" className="text-sm text-red-300">
          {geral}
        </p>
      )}
      {geral && <RetryButton retry={retry} disabled={enviando} />}

      <Button type="button" disabled={enviando} onClick={() => void enviar()} className="self-start">
        {atual
          ? enviando
            ? t.aluguel.renovando
            : t.aluguel.renovar
          : enviando
            ? t.aluguel.adicionando
            : t.aluguel.adicionar}
      </Button>
      <SlowHint ativo={enviando} />
    </section>
  );
}
