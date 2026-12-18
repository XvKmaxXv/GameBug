import { formatDayBr, PLAN_NAME, trialEnd, type Plan, type ProblemDetails } from "@gamebug/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { NetworkError } from "@/api/client";
import { isRetryable, problemOf } from "@/api/errors";
import { formatBRL } from "@/catalog/Price";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { BADGE_SWAP, TRIAL_OPEN } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";
import {
  CHARGES_KEY,
  fetchCharges,
  fetchPlans,
  fetchSubscription,
  invalidateSubscriptionData,
  PLANS_KEY,
  SUBSCRIPTION_KEY,
  subscribe,
} from "@/subscription/api";
import { CardForm } from "@/subscription/CardForm";
import { ChargesTable } from "@/subscription/ChargesTable";
import { MySubscription } from "@/subscription/MySubscription";
import { PlanCards } from "@/subscription/PlanCards";

interface Escolha {
  readonly plano: Plan;
  readonly teste: boolean;
}

/** `/assinatura`: comparativo dos planos, formulário do cartão e, com assinatura, "Minha assinatura". */
export function SubscriptionPage() {
  const { status } = useAuth();
  const logado = status === "logado";
  const client = useQueryClient();
  const trialAberto = useVariant(TRIAL_OPEN);
  const seloTrocado = useVariant(BADGE_SWAP);
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const [erro, setErro] = useState<ProblemDetails | undefined>(undefined);
  const [repetivel, setRepetivel] = useState(false);

  const cobrancas = useQuery({
    queryKey: CHARGES_KEY,
    queryFn: fetchCharges,
    enabled: logado,
  });
  const planos = useQuery({
    queryKey: [...PLANS_KEY, logado],
    queryFn: fetchPlans,
    enabled: status !== "carregando",
  });
  const assinatura = useQuery({
    queryKey: SUBSCRIPTION_KEY,
    queryFn: fetchSubscription,
    enabled: logado,
  });

  if (planos.isError || assinatura.isError) {
    return (
      <div role="alert" className="mx-auto flex max-w-4xl flex-col items-start gap-4 px-4 py-8">
        <p className="text-red-300">{t.assinatura.erro}</p>
        <Button
          type="button"
          variant="outline"
          onClick={() => void Promise.all([planos.refetch(), assinatura.refetch()])}
        >
          {t.assinatura.tentarNovamente}
        </Button>
      </div>
    );
  }
  if (!planos.data || (logado && assinatura.data === undefined)) {
    return (
      <p role="status" className="mx-auto max-w-4xl px-4 py-8 text-slate-400">
        {t.assinatura.carregando}
      </p>
    );
  }

  const atual = logado && assinatura.data && assinatura.data.status !== "encerrada" ? assinatura.data : null;
  const planoAtual = atual?.plano ?? null;
  const planoDoSelo: Plan | null =
    planoAtual && (seloTrocado ? (planoAtual === "premium" ? "basico" : "premium") : planoAtual);
  const hoje = planos.data.find((p) => p.hoje)?.hoje;
  const infoEscolhida = escolha ? planos.data.find((p) => p.id === escolha.plano) : undefined;
  const disponivel = planos.data.find((p) => p.id === "premium")?.teste_gratis_disponivel;
  const mostrarTeste = !logado || disponivel === true || trialAberto;

  const resumo = (() => {
    if (!escolha || !infoEscolhida) return "";
    const valor = formatBRL(infoEscolhida.preco);
    return escolha.teste && hoje
      ? t.assinatura.resumoTeste(formatDayBr(trialEnd(hoje)), valor)
      : t.assinatura.resumoPlano(PLAN_NAME[escolha.plano], valor);
  })();

  const confirmar = async (cartao: Parameters<typeof subscribe>[0]["cartao"]) => {
    if (!escolha) return;
    setErro(undefined);
    setRepetivel(false);
    try {
      const r = await subscribe({ plano: escolha.plano, teste_gratis: escolha.teste, cartao });
      client.setQueryData(SUBSCRIPTION_KEY, r.assinatura);
      setEscolha(null);
      void invalidateSubscriptionData(client);
    } catch (e) {
      setErro(problemOf(e));
      setRepetivel(isRetryable(e));
      // Sem resposta, a assinatura pode ter sido criada: relê antes que a pessoa tente de novo.
      if (e instanceof NetworkError) void invalidateSubscriptionData(client);
    }
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8">
      <h1 className="text-3xl font-bold text-white">{t.assinatura.titulo}</h1>
      <p className="text-slate-300">{t.assinatura.intro}</p>
      {atual && <MySubscription assinatura={atual} />}
      {logado && assinatura.data && (cobrancas.data || cobrancas.isError) && (
        <ChargesTable
          cobrancas={cobrancas.data}
          onTentarNovamente={cobrancas.isError ? () => void cobrancas.refetch() : undefined}
        />
      )}
      <PlanCards
        planos={planos.data}
        logado={logado}
        planoAtual={planoAtual}
        planoDoSelo={planoDoSelo}
        mostrarTeste={mostrarTeste}
        onEscolher={(plano, teste) => {
          setErro(undefined);
          setEscolha({ plano, teste });
        }}
      />
      {escolha && !atual && (
        <div className="flex flex-col gap-2">
          <CardForm
            resumo={resumo}
            botao={t.assinatura.confirmar}
            onSubmit={confirmar}
            erroServidor={erro}
            podeRepetir={repetivel}
          />
          <Button type="button" variant="ghost" className="self-start" onClick={() => setEscolha(null)}>
            {t.assinatura.voltar}
          </Button>
        </div>
      )}
    </div>
  );
}
