import { useState } from "react";
import { Link } from "react-router-dom";
import { apiPost } from "@/api/client";
import { errorMessage, fieldErrors } from "@/api/errors";
import { Field } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";

/** Pedir a recuperação de senha. A resposta é sempre a mesma, exista a conta ou não. */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [erroCampo, setErroCampo] = useState<string | undefined>();

  const enviar = async () => {
    setMensagem(null);
    setErro(null);
    setErroCampo(undefined);
    try {
      const r = await apiPost<{ mensagem: string }>("/auth/password/forgot", { email });
      setMensagem(r.mensagem);
    } catch (e) {
      const campo = fieldErrors(e)["email"];
      if (campo) setErroCampo(campo);
      else setErro(errorMessage(e));
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6">
      <h1 className="text-2xl font-bold text-white">{t.esqueci.titulo}</h1>
      <p className="text-sm text-slate-300">{t.esqueci.instrucao}</p>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void enviar();
        }}
        className="flex flex-col gap-4"
      >
        <Field
          id="esqueci-email"
          label={t.esqueci.email}
          type="email"
          autoComplete="email"
          value={email}
          error={erroCampo}
          onChange={(e) => setEmail(e.target.value)}
        />
        {erro && (
          <p role="alert" className="text-sm text-red-300">
            {erro}
          </p>
        )}
        {mensagem && (
          <p role="status" className="text-sm text-emerald-300">
            {mensagem}
          </p>
        )}
        <Button type="submit">{t.esqueci.enviar}</Button>
      </form>
      <Link
        to={email ? `/redefinir-senha?email=${encodeURIComponent(email)}` : "/redefinir-senha"}
        className="text-sm text-violet-300 hover:underline"
      >
        {t.esqueci.jaTenhoCodigo}
      </Link>
    </div>
  );
}
