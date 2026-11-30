import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { errorMessage } from "@/api/errors";
import { formatBRL, Price } from "@/catalog/Price";
import { useCart } from "@/commerce/useCart";
import { inputClass } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { APPLY_QUIET } from "@/presentation/ids";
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
  const silencioso = useVariant(APPLY_QUIET);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await aplicar(texto);
      setTexto("");
    } catch (err) {
      setErro(errorMessage(err));
    } finally {
      setEnviando(false);
    }
  };

  const tirar = async () => {
    setErro(null);
    try {
      await remover();
    } catch (err) {
      setErro(errorMessage(err));
    }
  };

  const mostrarEnvio = enviando && !silencioso;

  return (
    <div className="flex flex-col gap-2">
      {codigo && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-100">
          <span data-testid="carrinho-cupom-aplicado">{t.carrinho.cupomAplicado(codigo)}</span>
          <span className="text-emerald-300">- {formatBRL(desconto)}</span>
          <Button
            type="button"
            variant="outline"
            data-testid="carrinho-cupom-remover"
            onClick={() => void tirar()}
          >
            {t.carrinho.removerCupom}
          </Button>
        </div>
      )}
      <form onSubmit={(e) => void enviar(e)} className="flex items-end gap-2" noValidate>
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
        <Button type="submit" data-testid="carrinho-cupom-aplicar" disabled={mostrarEnvio}>
          {mostrarEnvio ? t.carrinho.aplicando : t.carrinho.aplicar}
        </Button>
      </form>
      {erro && (
        <p role="alert" className="text-sm text-red-300">
          {erro}
        </p>
      )}
    </div>
  );
}

export function CartPage() {
  const cart = useCart();
  const [erroItem, setErroItem] = useState<string | null>(null);
  const { data } = cart;

  const removerItem = async (jogoId: number) => {
    setErroItem(null);
    try {
      await cart.remover(jogoId);
    } catch (e) {
      setErroItem(errorMessage(e));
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

          <Cupom
            codigo={data.cupom?.codigo ?? null}
            desconto={data.desconto_cupom}
            aplicar={cart.aplicarCupom}
            remover={cart.removerCupom}
          />

          <dl className="flex flex-col gap-1 rounded-lg border border-slate-800 p-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-400">{t.carrinho.subtotal}</dt>
              <dd data-testid="carrinho-subtotal" className="text-slate-100">
                {formatBRL(data.subtotal)}
              </dd>
            </div>
            {data.cupom && (
              <div className="flex justify-between">
                <dt className="text-slate-400">{t.carrinho.desconto}</dt>
                <dd data-testid="carrinho-desconto" className="text-emerald-300">
                  - {formatBRL(data.desconto_cupom)}
                </dd>
              </div>
            )}
            <div className="flex justify-between text-lg font-semibold text-white">
              <dt>{t.carrinho.total}</dt>
              <dd data-testid="carrinho-total">{formatBRL(data.total)}</dd>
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
