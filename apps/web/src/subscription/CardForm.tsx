import { subscriptionCardSchema, type ProblemDetails, type SubscriptionCard } from "@gamebug/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { maskCard, maskCvv, maskExpiry } from "@/commerce/masks";
import { Field } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { SlowHint } from "@/incidents/SlowHint";
import { t } from "@/i18n/pt-BR";
import { CONFIRM_SLOW } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";

const CAMPOS = ["numero", "nome", "validade", "cvv"] as const;
const VAZIO: SubscriptionCard = { numero: "", nome: "", validade: "", cvv: "" };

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

interface CardFormProps {
  /** Texto do resumo mostrado acima dos campos. */
  readonly resumo: string;
  /** Rótulo do botão de confirmar. */
  readonly botao: string;
  readonly onSubmit: (cartao: SubscriptionCard) => Promise<void>;
  /** Erro da última tentativa: 422 vira erro no campo (`cartao.numero`...), o resto vira alerta. */
  readonly erroServidor?: ProblemDetails | undefined;
  /** O erro foi sem resposta ou 503: o alerta ganha "Tentar de novo", que envia os mesmos dados. */
  readonly podeRepetir?: boolean;
}

/** Formulário de cartão da assinatura: as mesmas regras e máscaras do checkout, sem parcelas. */
export function CardForm({ resumo, botao, onSubmit, erroServidor, podeRepetir = false }: CardFormProps) {
  const envioLivre = useVariant(CONFIRM_SLOW);
  const [enviando, setEnviando] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<SubscriptionCard>({
    resolver: zodResolver(subscriptionCardSchema),
    defaultValues: VAZIO,
    shouldFocusError: false,
  });

  const doServidor = CAMPOS.filter((c) => erroServidor?.errors?.some((x) => x.campo === `cartao.${c}`));
  const alerta = erroServidor && doServidor.length === 0 ? erroServidor.detail || erroServidor.title : null;

  useEffect(() => {
    if (!erroServidor?.errors) return;
    const campos = CAMPOS.filter((c) => erroServidor.errors?.some((x) => x.campo === `cartao.${c}`));
    for (const c of campos) {
      const msg = erroServidor.errors.find((x) => x.campo === `cartao.${c}`)?.mensagem ?? "";
      setError(c, { type: "servidor", message: msg });
    }
    if (campos[0]) setFocus(campos[0]);
  }, [erroServidor, setError, setFocus]);

  const enviar = async (cartao: SubscriptionCard) => {
    if (enviando && !envioLivre) return;
    setEnviando(true);
    try {
      await onSubmit(cartao);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form
      noValidate
      aria-label={t.assinatura.formTitulo}
      data-testid="assinatura-form"
      onSubmit={(e) => void handleSubmit(enviar)(e)}
      className="flex flex-col gap-4 rounded-lg border border-slate-800 p-4"
    >
      <p data-testid="assinatura-resumo" className="text-lg font-semibold text-white">
        {resumo}
      </p>
      <Field
        id="assinatura-numero"
        data-testid="assinatura-numero"
        label={t.assinatura.numero}
        inputMode="numeric"
        autoComplete="cc-number"
        placeholder="0000 0000 0000 0000"
        error={errors.numero?.message}
        {...comMascara(register("numero"), maskCard)}
      />
      <Field
        id="assinatura-nome"
        data-testid="assinatura-nome"
        label={t.assinatura.nomeCartao}
        autoComplete="cc-name"
        error={errors.nome?.message}
        {...register("nome")}
      />
      <div className="grid grid-cols-2 gap-4">
        <Field
          id="assinatura-validade"
          data-testid="assinatura-validade"
          label={t.assinatura.validade}
          inputMode="numeric"
          autoComplete="cc-exp"
          placeholder="MM/AA"
          error={errors.validade?.message}
          {...comMascara(register("validade"), maskExpiry)}
        />
        <Field
          id="assinatura-cvv"
          data-testid="assinatura-cvv"
          label={t.assinatura.cvv}
          inputMode="numeric"
          autoComplete="cc-csc"
          maxLength={3}
          error={errors.cvv?.message}
          {...comMascara(register("cvv"), maskCvv)}
        />
      </div>
      {alerta && (
        <p role="alert" data-testid="assinatura-alerta" className="text-sm text-red-300">
          {alerta}
        </p>
      )}
      {alerta && podeRepetir && (
        <Button
          type="button"
          variant="outline"
          className="self-start"
          disabled={enviando && !envioLivre}
          onClick={() => void handleSubmit(enviar)()}
        >
          {t.incidentes.tentarDeNovo}
        </Button>
      )}
      <Button
        type="submit"
        data-testid="assinatura-confirmar"
        className="self-start"
        disabled={enviando && !envioLivre}
      >
        {enviando && !envioLivre ? t.assinatura.assinando : botao}
      </Button>
      <SlowHint ativo={enviando && !envioLivre} />
    </form>
  );
}
