import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { ApiError } from "@/api/client";
import { useAuth } from "@/auth/AuthProvider";
import { inputClass } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { SessionNotice } from "@/presentation/SessionNotice";

const USUARIOS_TESTE = [
  "qa_user",
  "auth_bug_user",
  "checkout_bug_user",
  "rental_bug_user",
  "subscription_bug_user",
  "profile_bug_user",
  "resilience_bug_user",
  "visual_bug_user",
  "slow_user",
  "flaky_user",
  "unstable_user",
  "chaos_user",
];
const SENHA_COMUM = "gamebug123";

const formSchema = z.object({
  // Sem aparar: o nome de usuário é comparado exatamente, na tela e na API.
  usuario: z.string().refine((v) => v.trim().length > 0, t.login.informeUsuario),
  senha: z.string().min(1, t.login.informeSenha),
  seed: z.string().trim(),
});
type Form = z.infer<typeof formSchema>;

/**
 * Só caminhos do próprio site: "/x", nunca "//outro-site" ou "https://...". A origem é conferida pelo parser
 * de URL, porque o navegador lê "/\outro-site" e "/<tab>/outro-site" como "//outro-site".
 */
function destinoSeguro(volta: string | null): string {
  if (!volta?.startsWith("/")) return "/";
  let url: URL;
  try {
    url = new URL(volta, window.location.origin);
  } catch {
    return "/"; // Endereço que nem é URL ("//[", "/\exa mple.com"): também não é do site.
  }
  return url.origin === window.location.origin ? `${url.pathname}${url.search}${url.hash}` : "/";
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [erro, setErro] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Form>({
    resolver: zodResolver(formSchema),
    defaultValues: { usuario: "", senha: "", seed: "" },
  });

  const enviar = async (dados: Form) => {
    setErro(null);
    try {
      await login(dados.usuario, dados.senha, dados.seed || undefined);
      void navigate(destinoSeguro(params.get("volta")), { replace: true });
    } catch (e) {
      setErro(e instanceof ApiError ? e.problem.detail || e.message : t.login.erroInesperado);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6">
      <h1 className="text-2xl font-bold text-white">{t.login.titulo}</h1>
      <SessionNotice />
      {params.get("confirmado") === "1" && (
        <p
          role="status"
          className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
        >
          {t.auth.contaConfirmada}
        </p>
      )}

      <form noValidate onSubmit={(e) => void handleSubmit(enviar)(e)} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="login-usuario" className="text-sm font-medium">
            {t.login.usuario}
          </label>
          <input
            id="login-usuario"
            data-testid="login-usuario"
            autoComplete="username"
            aria-invalid={errors.usuario ? true : undefined}
            aria-describedby={errors.usuario ? "login-usuario-erro" : undefined}
            className={inputClass}
            {...register("usuario")}
          />
          {errors.usuario && (
            <p id="login-usuario-erro" className="text-sm text-red-300">
              {errors.usuario.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="login-senha" className="text-sm font-medium">
            {t.login.senha}
          </label>
          <input
            id="login-senha"
            data-testid="login-senha"
            type="password"
            autoComplete="current-password"
            aria-invalid={errors.senha ? true : undefined}
            aria-describedby={errors.senha ? "login-senha-erro" : undefined}
            className={inputClass}
            {...register("senha")}
          />
          {errors.senha && (
            <p id="login-senha-erro" className="text-sm text-red-300">
              {errors.senha.message}
            </p>
          )}
        </div>

        <details className="rounded-md border border-slate-800 px-3 py-2 text-sm">
          <summary className="cursor-pointer text-slate-300">{t.login.opcoesTeste}</summary>
          <div className="mt-3 flex flex-col gap-1">
            <label htmlFor="login-seed" className="text-sm font-medium">
              {t.login.seed}
            </label>
            <input id="login-seed" data-testid="login-seed" className={inputClass} {...register("seed")} />
          </div>
        </details>

        {erro && (
          <p role="alert" data-testid="login-erro" className="text-sm text-red-300">
            {erro}
          </p>
        )}

        <Button type="submit" data-testid="login-entrar" disabled={isSubmitting}>
          {isSubmitting ? t.login.entrando : t.login.entrar}
        </Button>
      </form>

      <div className="flex justify-between text-sm">
        <Link to="/esqueci-senha" data-testid="login-esqueci" className="text-violet-300 hover:underline">
          {t.login.esqueci}
        </Link>
        <Link to="/cadastro" data-testid="login-criar-conta" className="text-violet-300 hover:underline">
          {t.login.criarConta}
        </Link>
      </div>

      <section
        aria-labelledby="usuarios-teste"
        data-testid="login-usuarios-teste"
        className="rounded-md border border-slate-800 bg-slate-950/60 p-4 text-sm text-slate-300"
      >
        <h2 id="usuarios-teste" className="mb-2 font-semibold text-white">
          {t.login.usuariosTeste}
        </h2>
        <p className="font-mono text-xs leading-relaxed">{USUARIOS_TESTE.join(", ")}</p>
        <p className="mt-2">
          {t.login.senhaComum} <code className="font-mono text-violet-300">{SENHA_COMUM}</code>
        </p>
        <div className="mt-2 flex flex-col gap-1">
          <Link to="/docs/comece-aqui" className="text-violet-300 hover:underline">
            {t.login.comeceAqui}
          </Link>
          <Link to="/docs/90-guia-de-teste" className="text-violet-300 hover:underline">
            {t.login.verGuia}
          </Link>
        </div>
      </section>
    </div>
  );
}
