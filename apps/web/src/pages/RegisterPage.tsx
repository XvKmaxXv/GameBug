import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { apiPost } from "@/api/client";
import { errorMessage, fieldErrors } from "@/api/errors";
import { Field } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/pt-BR";

interface Form {
  nome: string;
  email: string;
  senha: string;
  confirmacao: string;
}

/** Criar conta. As regras dos campos ficam no servidor; a tela mostra os erros de cada campo. */
export function RegisterPage() {
  const navigate = useNavigate();
  const [erro, setErro] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Form>({ defaultValues: { nome: "", email: "", senha: "", confirmacao: "" } });

  const enviar = async ({ nome, email, senha }: Form) => {
    setErro(null);
    try {
      const r = await apiPost<{ email: string }>("/auth/register", { nome, email, senha });
      void navigate(`/confirmar?email=${encodeURIComponent(r.email)}`);
    } catch (e) {
      const porCampo = fieldErrors(e);
      for (const campo of ["nome", "email", "senha"] as const) {
        if (porCampo[campo]) setError(campo, { message: porCampo[campo] });
      }
      if (Object.keys(porCampo).length === 0) setErro(errorMessage(e));
    }
  };

  const obrigatorio = { required: t.cadastro.obrigatorio };
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6">
      <h1 className="text-2xl font-bold text-white">{t.cadastro.titulo}</h1>
      <form noValidate onSubmit={(e) => void handleSubmit(enviar)(e)} className="flex flex-col gap-4">
        <Field
          id="cadastro-nome"
          data-testid="cadastro-nome"
          label={t.cadastro.nome}
          autoComplete="name"
          error={errors.nome?.message}
          {...register("nome", obrigatorio)}
        />
        <Field
          id="cadastro-email"
          data-testid="cadastro-email"
          label={t.cadastro.email}
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register("email", obrigatorio)}
        />
        <Field
          id="cadastro-senha"
          data-testid="cadastro-senha"
          label={t.cadastro.senha}
          type="password"
          autoComplete="new-password"
          hint={t.cadastro.regraSenha}
          error={errors.senha?.message}
          {...register("senha", obrigatorio)}
        />
        <Field
          id="cadastro-confirmacao"
          data-testid="cadastro-confirmacao"
          label={t.cadastro.confirmacao}
          type="password"
          autoComplete="new-password"
          error={errors.confirmacao?.message}
          {...register("confirmacao", {
            ...obrigatorio,
            validate: (v, todos) => v === todos.senha || t.cadastro.senhasDiferentes,
          })}
        />
        {erro && (
          <p role="alert" data-testid="cadastro-erro" className="text-sm text-red-300">
            {erro}
          </p>
        )}
        <Button type="submit" data-testid="cadastro-criar" disabled={isSubmitting}>
          {isSubmitting ? t.cadastro.criando : t.cadastro.criar}
        </Button>
      </form>
      <Link to="/login" className="text-sm text-violet-300 hover:underline">
        {t.cadastro.jaTemConta}
      </Link>
    </div>
  );
}
