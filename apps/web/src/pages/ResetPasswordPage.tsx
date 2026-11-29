import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiPost } from "@/api/client";
import { errorMessage, fieldErrors } from "@/api/errors";
import { Field } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";

/** Definir a nova senha: pelo link do e-mail (?token=) basta a nova senha; senão, e-mail + código. */
export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [codigo, setCodigo] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [sucesso, setSucesso] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const enviar = async () => {
    setErro(null);
    setErros({});
    setEnviando(true);
    try {
      await apiPost(
        "/auth/password/reset",
        token ? { token, nova_senha: novaSenha } : { email, codigo, nova_senha: novaSenha },
      );
      setSucesso(true);
    } catch (e) {
      const porCampo = fieldErrors(e);
      setErros(porCampo);
      if (Object.keys(porCampo).length === 0) setErro(errorMessage(e));
    } finally {
      setEnviando(false);
    }
  };

  if (sucesso) {
    return (
      <div className="mx-auto flex max-w-md flex-col gap-6">
        <h1 className="text-2xl font-bold text-white">{t.redefinir.titulo}</h1>
        <p role="status" className="text-sm text-emerald-300">
          {t.redefinir.sucesso}
        </p>
        <Link to="/login" className="text-sm text-violet-300 hover:underline">
          {t.redefinir.irLogin}
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6">
      <h1 className="text-2xl font-bold text-white">{t.redefinir.titulo}</h1>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void enviar();
        }}
        className="flex flex-col gap-4"
      >
        {!token && (
          <>
            <Field
              id="redefinir-email"
              label={t.redefinir.email}
              type="email"
              autoComplete="email"
              value={email}
              error={erros["email"]}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Field
              id="redefinir-codigo"
              label={t.redefinir.codigo}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={codigo}
              error={erros["codigo"]}
              onChange={(e) => setCodigo(e.target.value)}
            />
          </>
        )}
        <Field
          id="redefinir-senha"
          label={t.redefinir.novaSenha}
          type="password"
          autoComplete="new-password"
          hint={t.cadastro.regraSenha}
          value={novaSenha}
          error={erros["nova_senha"]}
          onChange={(e) => setNovaSenha(e.target.value)}
        />
        {erro && (
          <p role="alert" className="text-sm text-red-300">
            {erro}
          </p>
        )}
        <Button type="submit" disabled={enviando}>
          {enviando ? t.redefinir.salvando : t.redefinir.salvar}
        </Button>
      </form>
    </div>
  );
}
