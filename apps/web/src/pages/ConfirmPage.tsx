import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { apiPost } from "@/api/client";
import { errorMessage } from "@/api/errors";
import { Field } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";

/** Confirmar o cadastro: pelo link do e-mail (?token=) a confirmação é automática; senão, e-mail + código. */
export function ConfirmPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const tentouToken = useRef(false);

  const confirmar = async (corpo: object) => {
    setErro(null);
    setAviso(null);
    setEnviando(true);
    try {
      await apiPost("/auth/confirm", corpo);
      void navigate("/login?confirmado=1");
    } catch (e) {
      setErro(errorMessage(e));
    } finally {
      setEnviando(false);
    }
  };

  useEffect(() => {
    if (!token || tentouToken.current) return;
    tentouToken.current = true;
    void confirmar({ token });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- roda uma vez, com o token do link
  }, [token]);

  const reenviar = async () => {
    setErro(null);
    setAviso(null);
    try {
      await apiPost("/auth/confirm/resend", { email });
      setAviso(t.confirmar.reenviado);
    } catch (e) {
      setErro(errorMessage(e));
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6">
      <h1 className="text-2xl font-bold text-white">{t.confirmar.titulo}</h1>
      <p className="text-sm text-slate-300">{t.confirmar.instrucao}</p>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void confirmar({ email, codigo });
        }}
        className="flex flex-col gap-4"
      >
        <Field
          id="confirmar-email"
          label={t.confirmar.email}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Field
          id="confirmar-codigo"
          label={t.confirmar.codigo}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
        />
        {erro && (
          <p role="alert" className="text-sm text-red-300">
            {erro}
          </p>
        )}
        {aviso && (
          <p role="status" className="text-sm text-emerald-300">
            {aviso}
          </p>
        )}
        <div className="flex gap-3">
          <Button type="submit" disabled={enviando}>
            {enviando ? t.confirmar.confirmando : t.confirmar.confirmar}
          </Button>
          <Button type="button" variant="ghost" onClick={() => void reenviar()}>
            {t.confirmar.reenviar}
          </Button>
        </div>
      </form>
      <Link
        to={email ? `/inbox?to=${encodeURIComponent(email)}` : "/inbox"}
        className="text-sm text-violet-300 hover:underline"
      >
        {t.confirmar.verCaixa}
      </Link>
    </div>
  );
}
