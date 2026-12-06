import {
  addDays,
  formatDayBr,
  periodDays,
  PLAN_NAME,
  PLAN_PRICE,
  prorate,
  remainingDays,
  type Plan,
  type ProblemDetails,
  type Subscription,
  type SubscriptionCard,
  type SubscriptionResult,
} from "@gamebug/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError } from "@/api/client";
import { formatBRL } from "@/catalog/Price";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import {
  cancelSubscription,
  changePlan,
  invalidateSubscriptionData,
  reactivate,
  retryCharge,
  SUBSCRIPTION_KEY,
  updateCard,
} from "@/subscription/api";
import { CancelDialog } from "@/subscription/CancelDialog";
import { CardForm } from "@/subscription/CardForm";

const erroGenerico = (): ProblemDetails => ({
  type: "about:blank",
  title: "Erro",
  status: 0,
  detail: t.erroGenerico,
});

const outroPlano = (p: Plan): Plan => (p === "premium" ? "basico" : "premium");

/** "Minha assinatura": plano, status, datas, cartão, aviso de pendência e as ações de cada status. */
export function MySubscription({ assinatura }: { assinatura: Subscription }) {
  const client = useQueryClient();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<ProblemDetails | undefined>(undefined);
  const [confirmandoUpgrade, setConfirmandoUpgrade] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [trocandoCartao, setTrocandoCartao] = useState(false);

  const { status, plano, proxima_cobranca: proxima } = assinatura;

  /** Roda uma ação; sucesso atualiza a assinatura e recarrega planos, cobranças e biblioteca. */
  const executar = async (acao: () => Promise<Subscription | SubscriptionResult>): Promise<boolean> => {
    setErro(undefined);
    setOcupado(true);
    try {
      const r = await acao();
      client.setQueryData(SUBSCRIPTION_KEY, "assinatura" in r ? r.assinatura : r);
      void invalidateSubscriptionData(client);
      return true;
    } catch (e) {
      setErro(e instanceof ApiError ? e.problem : erroGenerico());
      // Recusa (402): a cobrança recusada fica no histórico, então os dados são lidos de novo.
      if (e instanceof ApiError && e.status === 402) void invalidateSubscriptionData(client);
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const mudarPlano = async (alvo: Plan) => {
    if (await executar(() => changePlan({ plano: alvo }))) setConfirmandoUpgrade(false);
  };

  const cancelar = async () => {
    if (await executar(cancelSubscription)) setCancelando(false);
  };

  const salvarCartao = async (cartao: SubscriptionCard) => {
    if (await executar(() => updateCard(cartao))) setTrocandoCartao(false);
  };

  const valorProporcional = proxima
    ? prorate(
        PLAN_PRICE.premium - PLAN_PRICE.basico,
        remainingDays(assinatura.hoje, proxima.data),
        periodDays(assinatura.periodo_inicio, proxima.data),
      ) / 100
    : 0;

  const podeMudar = status === "teste" || status === "ativa";
  const alvo = outroPlano(plano);

  return (
    <section
      data-testid="minha-assinatura"
      aria-labelledby="minha-assinatura-titulo"
      className="flex flex-col gap-3 rounded-lg border border-slate-800 p-4"
    >
      <h2 id="minha-assinatura-titulo" className="text-xl font-semibold text-white">
        {t.assinatura.minha}
      </h2>
      {status === "pendente" && assinatura.pendente_desde && (
        <p
          role="alert"
          data-testid="assinatura-aviso-pendente"
          className="rounded-md border border-amber-500 p-3 text-sm text-amber-200"
        >
          {t.assinatura.avisoPendente(
            assinatura.motivo_recusa ?? "",
            formatDayBr(addDays(assinatura.pendente_desde, 6)),
          )}
        </p>
      )}
      <dl className="flex flex-col gap-1 text-sm">
        <div className="flex gap-2">
          <dt className="text-slate-400">{t.assinatura.plano}</dt>
          <dd data-testid="assinatura-plano" className="text-slate-100">
            {PLAN_NAME[plano]}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-slate-400">{t.assinatura.status}</dt>
          <dd data-testid="assinatura-status" className="text-slate-100">
            {t.assinatura.statusNome[status]}
          </dd>
        </div>
        {proxima && (
          <div>
            <p data-testid="assinatura-proxima" className="text-slate-100">
              {t.assinatura.proxima(formatBRL(PLAN_PRICE[proxima.plano] / 100), formatDayBr(proxima.data))}
            </p>
          </div>
        )}
        {status === "cancelada" && assinatura.acesso_ate && (
          <div>
            <p data-testid="assinatura-proxima" className="text-slate-100">
              {t.assinatura.acessoAte(formatDayBr(assinatura.acesso_ate))}
            </p>
          </div>
        )}
        <div className="flex gap-2">
          <dt className="text-slate-400">{t.assinatura.cartao}</dt>
          <dd data-testid="assinatura-cartao" className="text-slate-100">
            {t.assinatura.cartaoFinal(assinatura.cartao.final)}
          </dd>
        </div>
        {assinatura.downgrade_para && proxima && (
          <div>
            <p data-testid="assinatura-downgrade" className="text-slate-100">
              {t.assinatura.downgradeAgendado(
                PLAN_NAME[assinatura.downgrade_para],
                formatDayBr(proxima.data),
              )}
            </p>
          </div>
        )}
      </dl>

      {erro && !trocandoCartao && !cancelando && (
        <p role="alert" data-testid="assinatura-erro" className="text-sm text-red-300">
          {erro.detail || erro.title}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {podeMudar && assinatura.downgrade_para && (
          <Button
            type="button"
            data-testid="assinatura-manter"
            variant="outline"
            disabled={ocupado}
            onClick={() => void mudarPlano(plano)}
          >
            {t.assinatura.manter(PLAN_NAME[plano])}
          </Button>
        )}
        {podeMudar && !assinatura.downgrade_para && alvo === "premium" && (
          <Button
            type="button"
            data-testid="assinatura-mudar-premium"
            variant="outline"
            disabled={ocupado}
            onClick={() => setConfirmandoUpgrade(true)}
          >
            {t.assinatura.mudarPara(PLAN_NAME.premium)}
          </Button>
        )}
        {podeMudar && !assinatura.downgrade_para && alvo === "basico" && (
          <Button
            type="button"
            data-testid="assinatura-mudar-basico"
            variant="outline"
            disabled={ocupado}
            onClick={() => void mudarPlano("basico")}
          >
            {t.assinatura.mudarPara(PLAN_NAME.basico)}
          </Button>
        )}
        {status === "pendente" && (
          <Button
            type="button"
            data-testid="assinatura-pagar-agora"
            disabled={ocupado}
            onClick={() => void executar(retryCharge)}
          >
            {t.assinatura.pagarAgora}
          </Button>
        )}
        {status === "cancelada" && (
          <Button
            type="button"
            data-testid="assinatura-reativar"
            disabled={ocupado}
            onClick={() => void executar(reactivate)}
          >
            {t.assinatura.reativar}
          </Button>
        )}
        {status !== "encerrada" && (
          <Button
            type="button"
            data-testid="assinatura-trocar-cartao"
            variant="outline"
            disabled={ocupado}
            onClick={() => {
              setErro(undefined);
              setTrocandoCartao(true);
            }}
          >
            {t.assinatura.trocarCartao}
          </Button>
        )}
        {(podeMudar || status === "pendente") && (
          <Button
            type="button"
            data-testid="assinatura-cancelar"
            variant="ghost"
            disabled={ocupado}
            onClick={() => {
              setErro(undefined);
              setCancelando(true);
            }}
          >
            {t.assinatura.cancelar}
          </Button>
        )}
      </div>

      {confirmandoUpgrade && (
        <div className="flex flex-col gap-2 rounded-md border border-slate-700 p-3">
          <p data-testid="assinatura-upgrade-texto" className="text-slate-100">
            {status === "teste"
              ? t.assinatura.confirmarUpgradeTeste
              : t.assinatura.confirmarUpgrade(formatBRL(valorProporcional))}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              data-testid="assinatura-confirmar-mudanca"
              disabled={ocupado}
              onClick={() => void mudarPlano("premium")}
            >
              {t.assinatura.confirmarMudanca}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setErro(undefined);
                setConfirmandoUpgrade(false);
              }}
            >
              {t.assinatura.voltar}
            </Button>
          </div>
        </div>
      )}

      {trocandoCartao && (
        <div className="flex flex-col gap-2">
          <CardForm
            resumo={t.assinatura.novoCartao}
            botao={t.assinatura.salvarCartao}
            onSubmit={salvarCartao}
            erroServidor={erro}
          />
          <Button
            type="button"
            variant="ghost"
            className="self-start"
            onClick={() => {
              setErro(undefined);
              setTrocandoCartao(false);
            }}
          >
            {t.assinatura.voltar}
          </Button>
        </div>
      )}

      {cancelando && (
        <CancelDialog
          texto={
            status === "pendente"
              ? t.assinatura.dialogoTextoPendente
              : t.assinatura.dialogoTexto(formatDayBr(assinatura.periodo_fim))
          }
          erro={erro ? erro.detail || erro.title : undefined}
          ocupado={ocupado}
          onConfirmar={() => void cancelar()}
          onFechar={() => {
            setErro(undefined);
            setCancelando(false);
          }}
        />
      )}
    </section>
  );
}
