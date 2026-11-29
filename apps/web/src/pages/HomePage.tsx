import type { GameSummary, Home } from "@gamebug/shared";
import { useEffect, useId, useState } from "react";
import { Link } from "react-router-dom";
import { fetchHome } from "@/catalog/api";
import { GameCard } from "@/catalog/GameCard";
import { Carousel } from "@/components/Carousel";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";

type Carga = { estado: "carregando" } | { estado: "ok"; home: Home } | { estado: "erro" };

function Vitrine({ titulo, jogos, vazio }: { titulo: string; jogos: GameSummary[]; vazio?: string }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-2xl font-bold text-white">
        {titulo}
      </h2>
      {jogos.length === 0 && vazio ? (
        <p className="text-slate-400">{vazio}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {jogos.map((j) => (
            <li key={j.id}>
              <GameCard jogo={j} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const linkTodos = (
  <Button asChild>
    <Link to="/jogos">{t.home.verTodos}</Link>
  </Button>
);

export function HomePage() {
  const [carga, setCarga] = useState<Carga>({ estado: "carregando" });
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    let vivo = true;
    setCarga({ estado: "carregando" });
    fetchHome().then(
      (home) => vivo && setCarga({ estado: "ok", home }),
      () => vivo && setCarga({ estado: "erro" }),
    );
    return () => {
      vivo = false;
    };
  }, [versao]);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-8">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <h1 className="text-4xl font-extrabold tracking-tight text-white">{t.app.nome}</h1>
          <p className="text-slate-300">{t.app.slogan}</p>
        </div>
        <div className="flex gap-3">
          {linkTodos}
          <Button asChild variant="outline">
            <Link to="/docs">{t.home.verDocumentacao}</Link>
          </Button>
        </div>
      </div>

      {carga.estado === "carregando" && (
        <p role="status" className="text-slate-400">
          {t.home.carregando}
        </p>
      )}
      {carga.estado === "erro" && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-red-300">{t.home.erro}</p>
          <Button type="button" variant="outline" onClick={() => setVersao((v) => v + 1)}>
            {t.home.tentarNovamente}
          </Button>
        </div>
      )}
      {carga.estado === "ok" && (
        <>
          <Carousel itens={carga.home.destaques} />
          <Vitrine titulo={t.home.emPromocao} jogos={carga.home.em_promocao} vazio={t.home.semPromocoes} />
          <Vitrine titulo={t.home.maisBemAvaliados} jogos={carga.home.mais_bem_avaliados} />
          <div className="flex justify-center">{linkTodos}</div>
        </>
      )}
    </div>
  );
}
