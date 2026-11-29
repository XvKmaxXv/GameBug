import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { t } from "@/i18n/pt-BR";
import { hasVariant } from "./flags";
import { NOTICE_PLAIN } from "./ids";

const CLASSE = "rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200";

/** Aviso de sessão expirada, mostrado em `/login?expirou=1`. */
export function SessionNotice() {
  const [params] = useSearchParams();
  const expirou = params.get("expirou") === "1";
  const [simples, setSimples] = useState<boolean | null>(null);

  useEffect(() => {
    if (!expirou) return;
    let ativo = true;
    void hasVariant(NOTICE_PLAIN).then((v) => ativo && setSimples(v));
    return () => {
      ativo = false;
    };
  }, [expirou]);

  if (!expirou || simples === null) return null;
  return simples ? (
    <p className={CLASSE}>{t.auth.sessaoExpirada}</p>
  ) : (
    <p role="alert" className={CLASSE}>
      {t.auth.sessaoExpirada}
    </p>
  );
}
