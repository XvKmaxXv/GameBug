import { brasiliaDay, formatDayBr, PLAN_NAME, type Charge } from "@gamebug/shared";
import { formatBRL } from "@/catalog/Price";
import { t } from "@/i18n/pt-BR";

/** Histórico de cobranças da assinatura, da mais nova para a mais antiga (como a API devolve). */
export function ChargesTable({ cobrancas }: { cobrancas: readonly Charge[] }) {
  return (
    <section
      data-testid="assinatura-historico"
      aria-labelledby="assinatura-historico-titulo"
      className="flex flex-col gap-3"
    >
      <h2 id="assinatura-historico-titulo" className="text-xl font-semibold text-white">
        {t.assinatura.historico}
      </h2>
      {cobrancas.length === 0 ? (
        <p className="text-slate-400">{t.assinatura.semCobrancas}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-200">
            <thead className="text-slate-400">
              <tr>
                {[
                  t.assinatura.colNumero,
                  t.assinatura.colData,
                  t.assinatura.colDescricao,
                  t.assinatura.colValor,
                  t.assinatura.colCartao,
                  t.assinatura.colStatus,
                ].map((c) => (
                  <th key={c} scope="col" className="px-2 py-1 font-medium">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cobrancas.map((c) => (
                <tr key={c.id} data-testid={`cobranca-${c.numero}`} className="border-t border-slate-800">
                  <td className="px-2 py-1">{c.numero}</td>
                  <td className="px-2 py-1">{formatDayBr(brasiliaDay(new Date(c.data)))}</td>
                  <td className="px-2 py-1">{t.assinatura.descricao[c.tipo](PLAN_NAME[c.plano])}</td>
                  <td className="px-2 py-1">{formatBRL(c.valor)}</td>
                  <td className="px-2 py-1">{t.assinatura.cartaoFinal(c.cartao_final)}</td>
                  <td className="px-2 py-1">
                    {c.status === "aprovada" ? t.assinatura.aprovada : t.assinatura.recusada(c.motivo ?? "")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
