import { addDays, brasiliaDay, formatDayBr, type Cart, type CartItem } from "@gamebug/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { errorMessage, fieldErrors } from "@/api/errors";
import { formatBRL, Price } from "@/catalog/Price";
import { CART_KEY } from "@/commerce/api";
import { useCart } from "@/commerce/useCart";
import { DateField } from "@/components/DateField";
import { inputClass } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { RetryButton } from "@/incidents/RetryButton";
import { SlowHint } from "@/incidents/SlowHint";
import { useRetry } from "@/incidents/useRetry";
import { t } from "@/i18n/pt-BR";
import { APPLY_QUIET, DAYS_OPEN, TOTAL_LAZY } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";

function Cupom({
  codigo,
  desconto,
  aplicar,
  remover,
}: {
  codigo: string | null;
  desconto: number;
  aplicar: (codigo: string) => Promise<unknown>;
  remover: () => Promise<unknown>;
}) {
  const variacao = useVariant(APPLY_QUIET);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const retry = useRetry();
  const client = useQueryClient();

  const aplicarCodigo = async (codigoDigitado: string): Promise<void> => {
    setErro(null);
    retry.limpar();
    setEnviando(true);
    try {
      await aplicar(codigoDigitado);
      setTexto("");
    } catch (err) {
      setErro(errorMessage(err));
      // Relido o carrinho, o cupom que já entrou não é aplicado de novo.
      retry.falhou(err, async () => {
        const atual = client.getQueryData<Cart>(CART_KEY)?.cupom?.codigo;
        if (atual?.toUpperCase() === codigoDigitado.trim().toUpperCase()) {
          setTexto("");
          setErro(null);
        } else await aplicarCodigo(codigoDigitado);
      });
    } finally {
      setEnviando(false);
    }
  };

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    void aplicarCodigo(texto);
  };

  const tirar = async (): Promise<void> => {
    setErro(null);
    retry.limpar();
    try {
      await remover();
    } catch (err) {
      setErro(errorMessage(err));
      retry.falhou(err, async () => {
        if (client.getQueryData<Cart>(CART_KEY)?.cupom) await tirar();
        else setErro(null);
      });
    }
  };

  const indicar = enviando && !variacao;

  return (
    <div className="flex flex-col gap-2">
      {codigo && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-100">
          <span>{t.carrinho.cupomAplicado(codigo)}</span>
          <span className="text-emerald-300">- {formatBRL(desconto)}</span>
          <Button
            type="button"
            variant="outline"
            aria-label={t.carrinho.removerCupomRotulo}
            data-testid="carrinho-cupom-remover"
            onClick={() => void tirar()}
          >
            {t.carrinho.removerCupom}
          </Button>
        </div>
      )}
      <form onSubmit={enviar} className="flex items-end gap-2" noValidate>
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor="carrinho-cupom" className="text-sm font-medium">
            {t.carrinho.cupom}
          </label>
          <input
            id="carrinho-cupom"
            data-testid="carrinho-cupom"
            type="text"
            autoComplete="off"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            className={inputClass}
          />
        </div>
        <Button type="submit" data-testid="carrinho-cupom-aplicar" disabled={indicar}>
          {indicar ? t.carrinho.aplicando : t.carrinho.aplicar}
        </Button>
      </form>
      <SlowHint ativo={indicar} />
      {erro && (
        <p role="alert" className="text-sm text-red-300">
          {erro}
        </p>
      )}
      {erro && <RetryButton retry={retry} disabled={indicar} />}
    </div>
  );
}

const PERIODOS = [3, 7, 14] as const;
const LIMITE_INICIO = 30;

/** Item de aluguel: datas, período e, fora da renovação, o início; trocar um deles chama o PATCH. */
function ItemAluguel({
  item,
  hoje,
  alterar,
}: {
  item: CartItem;
  hoje: string;
  alterar: (jogoId: number, corpo: { dias?: number; inicio?: string }) => Promise<unknown>;
}) {
  const renovacao = item.renovacao_de !== null || item.inicio === null;
  const [inicio, setInicio] = useState(item.inicio ?? "");
  const [saiu, setSaiu] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const idPeriodo = `carrinho-periodo-${item.slug}`;

  const passadoAberto = useVariant(DAYS_OPEN);
  const [erroServInicio, setErroServInicio] = useState<string | null>(null);
  const retry = useRetry();

  const enviar = async (corpo: { dias?: number; inicio?: string }): Promise<void> => {
    setErro(null);
    setErroServInicio(null);
    retry.limpar();
    try {
      await alterar(item.jogo_id, corpo);
    } catch (e) {
      retry.falhou(e, () => enviar(corpo));
      const campos = fieldErrors(e);
      if (corpo.inicio !== undefined) {
        // O servidor recusou a data: o campo volta ao valor que está no carrinho.
        setInicio(item.inicio ?? "");
        setErroServInicio(campos["inicio"] ?? campos["dias"] ?? errorMessage(e));
      } else {
        setErro(campos["dias"] ?? campos["inicio"] ?? errorMessage(e));
      }
    }
  };

  // Mesmas regras e mensagens do painel "Alugar" (início de hoje até hoje + 30).
  let erroInicio: string | undefined;
  if (inicio === "") erroInicio = saiu ? t.carrinho.erroInicio : undefined;
  else if (inicio < hoje && !passadoAberto) erroInicio = t.aluguel.erroPassado;
  else if (inicio > addDays(hoje, LIMITE_INICIO)) erroInicio = t.aluguel.erroLimite;

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm text-slate-200">{t.carrinho.aluguel}</span>
      {item.ultimo_dia && (
        <span data-testid={`carrinho-item-${item.slug}-datas`} className="text-sm text-slate-300">
          {renovacao
            ? t.carrinho.renovacaoAte(formatDayBr(item.ultimo_dia))
            : t.carrinho.datas(formatDayBr(item.inicio ?? ""), formatDayBr(item.ultimo_dia))}
        </span>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor={idPeriodo} className="text-sm font-medium">
          {t.carrinho.periodo}
        </label>
        <select
          id={idPeriodo}
          data-testid={`carrinho-item-${item.slug}-periodo`}
          value={item.dias ?? ""}
          onChange={(e) => void enviar({ dias: Number(e.target.value) })}
          className={inputClass}
        >
          {PERIODOS.map((n) => (
            <option key={n} value={n}>
              {t.detalhe.dias(n)}
            </option>
          ))}
        </select>
      </div>
      {!renovacao && (
        <DateField
          label={t.carrinho.inicio}
          testId={`carrinho-item-${item.slug}-inicio`}
          value={inicio}
          min={hoje}
          max={addDays(hoje, LIMITE_INICIO)}
          error={erroInicio ?? erroServInicio ?? undefined}
          onBlur={() => setSaiu(true)}
          onChange={(v) => {
            setInicio(v);
            setErro(null);
            setErroServInicio(null);
            const invalido = v < hoje ? !passadoAberto : v > addDays(hoje, LIMITE_INICIO);
            if (v !== "" && !invalido && v !== item.inicio) void enviar({ inicio: v });
          }}
        />
      )}
      {erro && (
        <p role="alert" className="text-sm text-red-300">
          {erro}
        </p>
      )}
      {(erro || erroServInicio) && <RetryButton retry={retry} />}
    </div>
  );
}

interface Totais {
  subtotal: number;
  desconto: number;
  total: number;
}
const totaisDe = (c: Cart): Totais => ({ subtotal: c.subtotal, desconto: c.desconto_cupom, total: c.total });

export function CartPage() {
  const cart = useCart();
  const [erroItem, setErroItem] = useState<string | null>(null);
  const { data } = cart;
  const lazy = useVariant(TOTAL_LAZY);
  // Os totais da primeira carga da página; só a variação os mantém depois de trocar o período ou o início.
  const [carga, setCarga] = useState<Totais | null>(null);
  if (data && carga === null) setCarga(totaisDe(data));
  const renovarCarga = (c: Cart) => setCarga(totaisDe(c));
  const totais = lazy && carga ? carga : data ? totaisDe(data) : null;

  const retryItem = useRetry();
  const client = useQueryClient();

  const removerItem = async (jogoId: number): Promise<void> => {
    setErroItem(null);
    retryItem.limpar();
    try {
      renovarCarga(await cart.remover(jogoId));
    } catch (e) {
      setErroItem(errorMessage(e));
      // Relido o carrinho, o item que já saiu não é removido de novo.
      retryItem.falhou(e, async () => {
        const atual = client.getQueryData<Cart>(CART_KEY);
        if (!atual || atual.itens.some((i) => i.jogo_id === jogoId)) await removerItem(jogoId);
        else setErroItem(null);
      });
    }
  };

  if (!data) {
    if (cart.isError) {
      return (
        <div role="alert" className="mx-auto flex max-w-3xl flex-col items-start gap-4 px-4 py-8">
          <p className="text-red-300">{t.carrinho.erro}</p>
          <Button type="button" variant="outline" onClick={() => void cart.refetch()}>
            {t.carrinho.tentarNovamente}
          </Button>
        </div>
      );
    }
    return (
      <p role="status" className="mx-auto max-w-3xl px-4 py-8 text-slate-400">
        {t.carrinho.carregando}
      </p>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
      <h1 className="text-3xl font-bold text-white">{t.carrinho.titulo}</h1>

      {data.aviso_cupom && (
        <p
          role="status"
          data-testid="carrinho-aviso"
          className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200"
        >
          {data.aviso_cupom}
        </p>
      )}

      {data.itens.length === 0 ? (
        <div data-testid="carrinho-vazio" className="flex flex-col items-start gap-3">
          <p className="text-slate-200">{t.carrinho.vazio}</p>
          <Link to="/jogos" className="text-violet-300 underline hover:text-violet-200">
            {t.carrinho.verJogos}
          </Link>
        </div>
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {data.itens.map((item) => (
              <li
                key={item.jogo_id}
                data-testid={`carrinho-item-${item.slug}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 p-4"
              >
                <div className="flex flex-col gap-1">
                  <Link to={`/jogos/${item.slug}`} className="font-semibold text-white hover:underline">
                    {item.nome}
                  </Link>
                  <Price
                    preco={item.preco}
                    promocional={item.preco_promocional}
                    emPromocao={item.em_promocao}
                    variacao={false}
                  />
                  {item.tipo === "aluguel" && (
                    <ItemAluguel
                      item={item}
                      hoje={brasiliaDay(new Date(data.agora))}
                      alterar={cart.alterar}
                    />
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  data-testid={`carrinho-remover-${item.slug}`}
                  aria-label={t.carrinho.removerItem(item.nome)}
                  onClick={() => void removerItem(item.jogo_id)}
                >
                  {t.carrinho.remover}
                </Button>
              </li>
            ))}
          </ul>
          {erroItem && (
            <p role="alert" className="text-sm text-red-300">
              {erroItem}
            </p>
          )}
          {erroItem && <RetryButton retry={retryItem} />}

          <Cupom
            codigo={data.cupom?.codigo ?? null}
            desconto={data.desconto_cupom}
            aplicar={async (c) => {
              const r = await cart.aplicarCupom(c);
              renovarCarga(r);
              return r;
            }}
            remover={async () => {
              const r = await cart.removerCupom();
              renovarCarga(r);
              return r;
            }}
          />

          <dl className="flex flex-col gap-1 rounded-lg border border-slate-800 p-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-400">{t.carrinho.subtotal}</dt>
              <dd data-testid="carrinho-subtotal" className="text-slate-100">
                {formatBRL(totais?.subtotal ?? data.subtotal)}
              </dd>
            </div>
            {data.cupom && (
              <div className="flex justify-between">
                <dt className="text-slate-400">{t.carrinho.desconto}</dt>
                <dd data-testid="carrinho-desconto" className="text-emerald-300">
                  - {formatBRL(totais?.desconto ?? data.desconto_cupom)}
                </dd>
              </div>
            )}
            <div className="flex justify-between text-lg font-semibold text-white">
              <dt>{t.carrinho.total}</dt>
              <dd data-testid="carrinho-total">{formatBRL(totais?.total ?? data.total)}</dd>
            </div>
          </dl>

          <Button asChild className="self-start">
            <Link to="/checkout" data-testid="carrinho-finalizar">
              {t.carrinho.finalizar}
            </Link>
          </Button>
        </>
      )}
    </div>
  );
}
