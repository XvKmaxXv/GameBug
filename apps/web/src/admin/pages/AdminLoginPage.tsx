import { type AdminLogin, adminLoginSchema } from "@gamebug/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Navigate, useLocation, useSearchParams } from "react-router-dom";
import { errorMessage } from "@/api/errors";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";
import { inputClass } from "@/components/Field";
import { useAdminAuth } from "../AdminAuthProvider";

/** Só telas do admin: "/admin/...", nunca "//outro-site", "https://..." nem telas do site. */
function destinoSeguro(volta: string | null): string {
  return volta && volta.startsWith("/admin/") && !volta.startsWith("//") ? volta : "/admin/sessoes";
}

export function AdminLoginPage() {
  const { status, entrar } = useAdminAuth();
  const [params] = useSearchParams();
  const aviso = (useLocation().state as { aviso?: string } | null)?.aviso;
  const [erro, setErro] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AdminLogin>({
    resolver: zodResolver(adminLoginSchema),
    defaultValues: { usuario: "", senha: "" },
  });

  if (status === "logado") return <Navigate to={destinoSeguro(params.get("volta"))} replace />;
  if (status === "carregando") {
    return (
      <p role="status" className="p-6 text-slate-400">
        {t.admin.carregando}
      </p>
    );
  }

  const enviar = async (dados: AdminLogin) => {
    setErro(null);
    try {
      await entrar(dados.usuario, dados.senha);
    } catch (e) {
      setErro(errorMessage(e));
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 px-4 py-16 text-slate-100">
      <main className="mx-auto flex max-w-sm flex-col gap-6">
        <h1 className="text-2xl font-bold text-white">{t.admin.login.titulo}</h1>
        {aviso && (
          <p role="alert" data-testid="admin-login-aviso" className="text-sm text-amber-300">
            {aviso}
          </p>
        )}
        <form noValidate onSubmit={(e) => void handleSubmit(enviar)(e)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="admin-login-usuario" className="text-sm font-medium">
              {t.admin.login.usuario}
            </label>
            <input
              id="admin-login-usuario"
              data-testid="admin-login-usuario"
              autoComplete="username"
              aria-invalid={errors.usuario ? true : undefined}
              aria-describedby={errors.usuario ? "admin-login-usuario-erro" : undefined}
              className={inputClass}
              {...register("usuario")}
            />
            {errors.usuario && (
              <p id="admin-login-usuario-erro" className="text-sm text-red-300">
                {errors.usuario.message}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="admin-login-senha" className="text-sm font-medium">
              {t.admin.login.senha}
            </label>
            <input
              id="admin-login-senha"
              data-testid="admin-login-senha"
              type="password"
              autoComplete="current-password"
              aria-invalid={errors.senha ? true : undefined}
              aria-describedby={errors.senha ? "admin-login-senha-erro" : undefined}
              className={inputClass}
              {...register("senha")}
            />
            {errors.senha && (
              <p id="admin-login-senha-erro" className="text-sm text-red-300">
                {errors.senha.message}
              </p>
            )}
          </div>

          {erro && (
            <p role="alert" data-testid="admin-login-erro" className="text-sm text-red-300">
              {erro}
            </p>
          )}

          <Button type="submit" data-testid="admin-login-entrar" disabled={isSubmitting}>
            {isSubmitting ? t.admin.login.entrando : t.admin.login.entrar}
          </Button>
        </form>
      </main>
    </div>
  );
}
