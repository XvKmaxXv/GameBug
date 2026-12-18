import {
  brasiliaDay,
  cartSchema,
  checkoutRequestSchema,
  formatDayBr,
  installmentOptions,
  isExpiryValid,
  parseExpiry,
  type Cart,
  type CheckoutRequest,
} from "@gamebug/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { forwardRef, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { get, useForm, type FieldErrors, type Resolver, type UseFormRegisterReturn } from "react-hook-form";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ApiError } from "@/api/client";
import { errorMessage, fieldErrors, isRetryable } from "@/api/errors";
import { formatBRL } from "@/catalog/Price";
import { WISHLIST_KEY } from "@/wishlist/api";
import { CART_KEY, checkout, LIBRARY_GAME_KEY, LIBRARY_KEY, ORDERS_KEY, RENTALS_KEY } from "@/commerce/api";
import { maskCard, maskCpf, maskCvv, maskExpiry } from "@/commerce/masks";
import { useCart } from "@/commerce/useCart";
import { Field, inputClass } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { SlowHint } from "@/incidents/SlowHint";
import { t } from "@/i18n/pt-BR";
import { uuidV4 } from "@/lib/uuid";
import { ERRORS_PLAIN, EXPIRY_LOOSE, PAY_OPEN } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";

/** Valores do formulário: os campos do cartão ficam guardados mesmo com o Pix escolhido. */
interface FormEntrada {
  comprador: { nome: string; cpf: string; email: string };
  pagamento: {
    tipo: "cartao" | "pix";
    numero: string;
    nome: string;
    validade: string;
    cvv: string;
    parcelas: number;
  };
}
type FormSaida = Omit<CheckoutRequest, "total_esperado">;

const formSchema = checkoutRequestSchema.omit({ total_esperado: true });
// O schema valida o corpo da API; a entrada do formulário tem os mesmos campos, com os do cartão sempre presentes.
const validarCorpo = zodResolver(formSchema) as unknown as Resolver<FormEntrada, unknown, FormSaida>;

/** Ordem dos campos na tela: o primeiro com erro recebe o foco. */
const CAMPOS = [
  "comprador.nome",
  "comprador.cpf",
  "comprador.email",
  "pagamento.numero",
  "pagamento.nome",
  "pagamento.validade",
  "pagamento.cvv",
  "pagamento.parcelas",
] as const;
type Campo = (typeof CAMPOS)[number];

const VAZIO: FormEntrada = {
  comprador: { nome: "", cpf: "", email: "" },
  pagamento: { tipo: "cartao", numero: "", nome: "", validade: "", cvv: "", parcelas: 1 },
};

/** Algum aluguel novo do carrinho começa antes de hoje (em Brasília, pelo relógio da sessão)? */
const aluguelComInicioPassado = (cart: Cart): boolean => {
  const hoje = brasiliaDay(new Date(cart.agora));
  return cart.itens.some((i) => i.tipo === "aluguel" && i.inicio !== null && i.inicio < hoje);
};

const vencida = (validade: string, agora: string) => {
  const v = parseExpiry(validade);
  return v !== null && !isExpiryValid(v, new Date(agora));
};

/** Aplica a máscara no valor digitado ou colado antes de o formulário lê-lo. */
function comMascara(reg: UseFormRegisterReturn, mascara: (v: string) => string): UseFormRegisterReturn {
  return {
    ...reg,
    onChange: (e) => {
      const el = e.target as HTMLInputElement;
      el.value = mascara(el.value);
      return reg.onChange(e);
    },
  };
}

type CampoProps = ComponentProps<typeof Field> & { readonly variacao: boolean };

/** Campo do checkout, nas duas apresentações do erro (escolhidas por `variacao`). */
const CampoCheckout = forwardRef<HTMLInputElement, CampoProps>(function CampoCheckout(
  { variacao, error, ...props },
  ref,
) {
  if (!variacao) return <Field ref={ref} error={error} {...props} />;
  return (
    <div className="flex flex-col gap-1">
      <Field ref={ref} {...props} />
      {error && <p className="text-sm text-red-300">{error}</p>}
    </div>
  );
});

function Resumo({ cart }: { cart: Cart }) {
  return (
    <section
      aria-labelledby="checkout-resumo"
      className="flex flex-col gap-3 rounded-lg border border-slate-800 p-4"
    >
      <h2 id="checkout-resumo" className="text-lg font-semibold text-white">
        {t.checkout.resumo}
      </h2>
      <ul className="flex flex-col gap-2 text-sm">
        {cart.itens.map((item) => (
          <li key={item.jogo_id} className="flex justify-between gap-3">
            <span className="flex flex-col text-slate-100">
              {item.nome}
              {item.tipo === "aluguel" && item.dias !== null && item.ultimo_dia !== null && (
                <span className="text-slate-400">
                  {item.renovacao_de !== null || item.inicio === null
                    ? t.aluguel.resumoRenovacao(item.dias, formatDayBr(item.ultimo_dia))
                    : t.aluguel.resumo(item.dias, formatDayBr(item.inicio), formatDayBr(item.ultimo_dia))}
                </span>
              )}
            </span>
            <span className="text-slate-100">{formatBRL(item.preco_vigente)}</span>
          </li>
        ))}
      </ul>
      <dl className="flex flex-col gap-1 border-t border-slate-800 pt-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-slate-400">{t.carrinho.subtotal}</dt>
          <dd className="text-slate-100">{formatBRL(cart.subtotal)}</dd>
        </div>
        {cart.cupom && (
          <div className="flex justify-between">
            <dt className="text-slate-400">
              {t.carrinho.desconto} ({cart.cupom.codigo})
            </dt>
            <dd className="text-emerald-300">- {formatBRL(cart.desconto_cupom)}</dd>
          </div>
        )}
        <div className="flex justify-between text-lg font-semibold text-white">
          <dt>{t.carrinho.total}</dt>
          <dd>{formatBRL(cart.total)}</dd>
        </div>
      </dl>
    </section>
  );
}

function Formulario({ cart, aoConcluir }: { cart: Cart; aoConcluir: () => void }) {
  const variacaoValidade = useVariant(EXPIRY_LOOSE);
  const variacaoPagar = useVariant(PAY_OPEN);
  const variacaoErros = useVariant(ERRORS_PLAIN);
  const client = useQueryClient();
  const navigate = useNavigate();
  const [aviso, setAviso] = useState<string | null>(null);
  const [linkCarrinho, setLinkCarrinho] = useState(false);
  const [repetivel, setRepetivel] = useState(false);
  const [pendentes, setPendentes] = useState(0);
  const ocupado = useRef(false);
  const chave = useRef<string | null>(null);

  // O resolver é criado uma vez; lê o relógio e as variações atuais por aqui.
  const atual = useRef({ agora: cart.agora, variacaoValidade, variacaoErros });
  atual.current = { agora: cart.agora, variacaoValidade, variacaoErros };

  const resolver = useMemo<Resolver<FormEntrada, unknown, FormSaida>>(
    () => async (values, ctx, opts) => {
      const r = await validarCorpo(values, ctx, opts);
      const { agora } = atual.current;
      const p = values.pagamento;
      const erros: FieldErrors<FormEntrada> = r.errors;
      if (
        p.tipo !== "cartao" ||
        atual.current.variacaoValidade ||
        erros.pagamento?.validade ||
        !vencida(p.validade, agora)
      ) {
        return r;
      }
      return {
        values: {},
        errors: {
          ...erros,
          pagamento: { ...erros.pagamento, validade: { type: "validade", message: t.checkout.vencido } },
        },
      };
    },
    [],
  );

  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    setValue,
    getValues,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormEntrada, unknown, FormSaida>({ resolver, defaultValues: VAZIO, shouldFocusError: false });

  const tipo = watch("pagamento.tipo");
  const opcoes = installmentOptions(Math.round(cart.total * 100));
  const maxParcelas = opcoes.length;

  useEffect(() => {
    if (getValues("pagamento.parcelas") > maxParcelas) setValue("pagamento.parcelas", 1);
  }, [maxParcelas, getValues, setValue]);

  const focarPrimeiro = (comErro: (campo: Campo) => boolean) => {
    if (atual.current.variacaoErros) return;
    const primeiro = CAMPOS.find(comErro);
    if (primeiro) setFocus(primeiro);
  };

  const tratarErro = (e: unknown) => {
    // O 409 traz o carrinho atual: um aluguel com início antes de hoje pede uma nova data no carrinho.
    let inicioPassou = false;
    if (e instanceof ApiError && e.status === 409) {
      const novo = cartSchema.safeParse((e.problem as { carrinho?: unknown }).carrinho);
      if (novo.success) {
        client.setQueryData(CART_KEY, novo.data);
        inicioPassou = aluguelComInicioPassado(novo.data);
      } else void client.invalidateQueries({ queryKey: CART_KEY });
    }
    const porCampo = fieldErrors(e);
    const conhecidos = CAMPOS.filter((c) => porCampo[c]);
    for (const c of conhecidos) setError(c, { type: "servidor", message: porCampo[c] ?? "" });
    if (conhecidos.length > 0) focarPrimeiro((c) => conhecidos.includes(c));
    else {
      const msg = errorMessage(e);
      setAviso(msg);
      setRepetivel(isRetryable(e));
      setLinkCarrinho(inicioPassou);
    }
  };

  const pagar = async (dados: FormSaida) => {
    if (!variacaoPagar && ocupado.current) return;
    ocupado.current = true;
    setPendentes((n) => n + 1);
    setAviso(null);
    setRepetivel(false);
    setLinkCarrinho(false);
    // Uma chave por tentativa: a mesma até chegar uma resposta de erro do servidor.
    const key = variacaoPagar ? uuidV4() : (chave.current ??= uuidV4());
    try {
      const pedido = await checkout({ ...dados, total_esperado: cart.total }, key);
      aoConcluir();
      void navigate(`/pedidos/${encodeURIComponent(pedido.id)}`, {
        state: { concluido: pedido.status === "pago" },
      });
      for (const queryKey of [CART_KEY, LIBRARY_KEY, LIBRARY_GAME_KEY, ORDERS_KEY, RENTALS_KEY, WISHLIST_KEY])
        void client.invalidateQueries({ queryKey });
    } catch (e) {
      // Só uma resposta 4xx do servidor encerra a tentativa. Sem resposta, ou com 5xx (ex.: 502 do proxy
      // depois de o servidor gravar), o pedido pode ter sido criado, e a mesma chave devolve o mesmo pedido.
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) chave.current = null;
      tratarErro(e);
    } finally {
      ocupado.current = false;
      setPendentes((n) => n - 1);
    }
  };

  const enviando = pendentes > 0;
  const erro = (c: Campo): string | undefined => {
    const e: { message?: string } | undefined = get(errors, c);
    return e?.message;
  };
  const campo = { variacao: variacaoErros };
  const enviar = handleSubmit(pagar, (errs) => focarPrimeiro((c) => get(errs, c) !== undefined));

  return (
    <form noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-lg font-semibold text-white">{t.checkout.comprador}</legend>
        <CampoCheckout
          {...campo}
          id="checkout-nome"
          label={t.checkout.nome}
          autoComplete="name"
          error={erro("comprador.nome")}
          {...register("comprador.nome")}
        />
        <CampoCheckout
          {...campo}
          id="checkout-cpf"
          label={t.checkout.cpf}
          inputMode="numeric"
          placeholder="000.000.000-00"
          error={erro("comprador.cpf")}
          {...comMascara(register("comprador.cpf"), maskCpf)}
        />
        <CampoCheckout
          {...campo}
          id="checkout-email"
          label={t.checkout.email}
          type="email"
          autoComplete="email"
          error={erro("comprador.email")}
          {...register("comprador.email")}
        />
      </fieldset>

      <div className="flex flex-col gap-4">
        <div role="radiogroup" aria-labelledby="checkout-forma" className="flex flex-col gap-2">
          <p id="checkout-forma" className="text-lg font-semibold text-white">
            {t.checkout.formaPagamento}
          </p>
          <label className="flex items-center gap-2 text-sm text-slate-100">
            <input type="radio" value="cartao" {...register("pagamento.tipo")} />
            {t.checkout.cartao}
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-100">
            <input type="radio" value="pix" {...register("pagamento.tipo")} />
            {t.checkout.pix}
          </label>
        </div>

        {tipo === "cartao" ? (
          <>
            <CampoCheckout
              {...campo}
              id="checkout-numero"
              label={t.checkout.numero}
              inputMode="numeric"
              autoComplete="cc-number"
              placeholder="0000 0000 0000 0000"
              error={erro("pagamento.numero")}
              {...comMascara(register("pagamento.numero"), maskCard)}
            />
            <CampoCheckout
              {...campo}
              id="checkout-nome-cartao"
              label={t.checkout.nomeCartao}
              autoComplete="cc-name"
              error={erro("pagamento.nome")}
              {...register("pagamento.nome")}
            />
            <div className="grid grid-cols-2 gap-4">
              <CampoCheckout
                {...campo}
                id="checkout-validade"
                label={t.checkout.validade}
                inputMode="numeric"
                autoComplete="cc-exp"
                placeholder="MM/AA"
                error={erro("pagamento.validade")}
                {...comMascara(register("pagamento.validade"), maskExpiry)}
              />
              <CampoCheckout
                {...campo}
                id="checkout-cvv"
                label={t.checkout.cvv}
                inputMode="numeric"
                autoComplete="cc-csc"
                maxLength={3}
                error={erro("pagamento.cvv")}
                {...comMascara(register("pagamento.cvv"), maskCvv)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="checkout-parcelas" className="text-sm font-medium">
                {t.checkout.parcelas}
              </label>
              <select
                id="checkout-parcelas"
                className={inputClass}
                {...(!variacaoErros && erro("pagamento.parcelas")
                  ? { "aria-invalid": true, "aria-describedby": "checkout-parcelas-erro" }
                  : {})}
                {...register("pagamento.parcelas", { valueAsNumber: true })}
              >
                {opcoes.map((o) => (
                  <option key={o.n} value={o.n}>
                    {t.checkout.parcela(
                      o.n,
                      formatBRL(o.parcelaCentavos / 100),
                      o.primeiraCentavos !== o.parcelaCentavos ? formatBRL(o.primeiraCentavos / 100) : null,
                    )}
                  </option>
                ))}
              </select>
              {erro("pagamento.parcelas") && (
                <p id={variacaoErros ? undefined : "checkout-parcelas-erro"} className="text-sm text-red-300">
                  {erro("pagamento.parcelas")}
                </p>
              )}
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-300">{t.checkout.pixInfo}</p>
        )}
      </div>

      {aviso && (
        <p role="alert" className="text-sm text-red-300">
          {aviso}
          {linkCarrinho && (
            <>
              {" "}
              <Link to="/carrinho" className="text-violet-300 underline hover:text-violet-200">
                {t.checkout.verCarrinho}
              </Link>
            </>
          )}
        </p>
      )}
      {aviso && repetivel && (
        // Sem resposta ou serviço indisponível: repete o envio com os mesmos dados e a mesma chave.
        <Button
          type="button"
          variant="outline"
          className="self-start"
          disabled={(enviando || isSubmitting) && !variacaoPagar}
          onClick={() => void enviar()}
        >
          {t.incidentes.tentarDeNovo}
        </Button>
      )}

      <Button type="submit" className="self-start" disabled={enviando && !variacaoPagar}>
        {enviando ? t.checkout.processando : t.checkout.pagar}
      </Button>
      <SlowHint ativo={enviando} />
    </form>
  );
}

/** Checkout: resumo do carrinho, dados do comprador e pagamento por cartão fictício ou Pix. */
export function CheckoutPage() {
  const cart = useCart();
  const concluido = useRef(false);
  const { data } = cart;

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

  if (data.itens.length === 0 && !concluido.current) return <Navigate to="/carrinho" replace />;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
      <h1 className="text-3xl font-bold text-white">{t.checkout.titulo}</h1>
      <Resumo cart={data} />
      <p
        role="note"
        className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200"
      >
        {t.checkout.aviso}
      </p>
      <Formulario
        cart={data}
        aoConcluir={() => {
          concluido.current = true;
        }}
      />
    </div>
  );
}
