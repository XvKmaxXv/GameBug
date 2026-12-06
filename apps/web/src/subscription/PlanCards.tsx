import { PLAN_NAME, type Plan, type PlanInfo } from "@gamebug/shared";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { fetchGames } from "@/catalog/api";
import { GameCover } from "@/catalog/cover";
import { formatBRL } from "@/catalog/Price";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";

interface PlanCardsProps {
  readonly planos: readonly PlanInfo[];
  readonly logado: boolean;
  /** Plano da assinatura atual (não encerrada), se houver. */
  readonly planoAtual: Plan | null;
  /** O plano que recebe o selo "Seu plano" (a variação troca o cartão). */
  readonly planoDoSelo: Plan | null;
  /** Mostra o botão do teste grátis. */
  readonly mostrarTeste: boolean;
  readonly onEscolher: (plano: Plan, teste: boolean) => void;
}

function Capas({ plano }: { plano: Plan }) {
  const { data } = useQuery({
    queryKey: ["games-plan", plano],
    queryFn: () => fetchGames({ plano, tamanho: 4 }),
  });
  if (!data || data.itens.length === 0) return null;
  return (
    <ul className="grid grid-cols-4 gap-2">
      {data.itens.slice(0, 4).map((g) => (
        <li key={g.id}>
          <GameCover slug={g.slug} nome={g.nome} className="aspect-[3/4] w-full rounded" />
        </li>
      ))}
    </ul>
  );
}

function PlanCard({
  plano,
  logado,
  planoAtual,
  planoDoSelo,
  mostrarTeste,
  onEscolher,
}: PlanCardsProps & { plano: PlanInfo }) {
  const id = plano.id;
  const login = "/login?volta=/assinatura";
  const podeAssinar = planoAtual === null;
  const botaoAssinar = logado ? (
    <Button type="button" data-testid={`plano-${id}-assinar`} onClick={() => onEscolher(id, false)}>
      {t.assinatura.assinar}
    </Button>
  ) : (
    <Button asChild>
      <Link to={login} data-testid={`plano-${id}-assinar`}>
        {t.assinatura.assinar}
      </Link>
    </Button>
  );
  const botaoTeste =
    id === "premium" && mostrarTeste ? (
      logado ? (
        <Button
          type="button"
          variant="outline"
          data-testid={`plano-${id}-teste`}
          onClick={() => onEscolher(id, true)}
        >
          {t.assinatura.teste(plano.teste_gratis_dias)}
        </Button>
      ) : (
        <Button asChild variant="outline">
          <Link to={login} data-testid={`plano-${id}-teste`}>
            {t.assinatura.teste(plano.teste_gratis_dias)}
          </Link>
        </Button>
      )
    ) : null;

  return (
    <section
      data-testid={`plano-${id}`}
      aria-labelledby={`plano-${id}-nome`}
      className="flex flex-col gap-4 rounded-lg border border-slate-800 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={`plano-${id}-nome`} className="text-xl font-semibold text-white">
          {PLAN_NAME[id]}
        </h2>
        {planoDoSelo === id && (
          <span
            data-testid={`plano-${id}-selo`}
            className="rounded-full bg-violet-600 px-3 py-1 text-xs font-medium text-white"
          >
            {t.assinatura.seuPlano}
          </span>
        )}
      </div>
      <p data-testid={`plano-${id}-preco`} className="text-2xl font-bold text-white">
        {t.assinatura.preco(formatBRL(plano.preco))}
      </p>
      <p className="text-slate-300">{t.assinatura.jogos(plano.jogos_inclusos)}</p>
      <Capas plano={id} />
      <Link to={`/jogos?plano=${id}`} className="text-violet-300 underline hover:text-violet-200">
        {t.assinatura.verJogos}
      </Link>
      {podeAssinar && (
        <div className="flex flex-wrap gap-2">
          {botaoAssinar}
          {botaoTeste}
        </div>
      )}
    </section>
  );
}

/** O comparativo: um cartão por plano, com preço, jogos inclusos, capas de exemplo e os botões. */
export function PlanCards(props: PlanCardsProps) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {props.planos.map((p) => (
        <PlanCard key={p.id} {...props} plano={p} />
      ))}
    </div>
  );
}
