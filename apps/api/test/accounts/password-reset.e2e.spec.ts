import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login } from "../helpers/login";

const MENSAGEM_FORGOT = "Se o e-mail estiver cadastrado, enviaremos as instruções.";

type Msg = { assunto: string; codigo: string | null; links: string[]; corpo_texto: string };

function suite(nome: string, env: Record<string, string>, bugsLigados: boolean) {
  describe(nome, () => {
    let app: INestApplication;
    let server: ReturnType<INestApplication["getHttpServer"]>;

    const caixa = async (to: string) => (await request(server).get("/api/inbox").query({ to })).body as Msg[];
    const ultimo = async (to: string, assunto: string) =>
      (await caixa(to)).find((m) => m.assunto === assunto)!;
    const contaAtiva = async (email: string) => {
      await request(server)
        .post("/api/auth/register")
        .send({ nome: "Ana Teste", email, senha: "segredo123" });
      const conf = await ultimo(email, "Confirme seu cadastro no GameBug");
      await request(server).post("/api/auth/confirm").send({ email, codigo: conf.codigo });
    };
    const esqueci = (email: string) => request(server).post("/api/auth/password/forgot").send({ email });
    const redefinir = (body: object) => request(server).post("/api/auth/password/reset").send(body);
    const avancarConta = (email: string, minutos: number) =>
      request(server).post("/api/test/account-clock/advance").send({ email, minutos });

    beforeAll(async () => {
      app = await createTestApp({ env });
      server = app.getHttpServer();
    });
    afterAll(async () => app.close());
    beforeEach(async () => truncateAll(app.get(PrismaService)));

    it("forgot de e-mail inexistente → 202 com a mesma mensagem, nenhum e-mail", async () => {
      const r = await esqueci("ninguem@exemplo.test");
      expect(r.status).toBe(202);
      expect(r.body).toEqual({ mensagem: MENSAGEM_FORGOT });
      expect(await caixa("ninguem@exemplo.test")).toEqual([]);
    });

    it("forgot de conta pendente → 202, nenhum e-mail de redefinição", async () => {
      await request(server)
        .post("/api/auth/register")
        .send({ nome: "Pê", email: "pendente@exemplo.test", senha: "segredo123" });
      const r = await esqueci("pendente@exemplo.test");
      expect(r.status).toBe(202);
      expect(r.body).toEqual({ mensagem: MENSAGEM_FORGOT });
      expect((await caixa("pendente@exemplo.test")).map((m) => m.assunto)).toEqual([
        "Confirme seu cadastro no GameBug",
      ]);
    });

    it("fluxo completo por código: senha antiga falha, nova funciona, sessão aberta antes cai", async () => {
      await contaAtiva("troca@exemplo.test");
      const antes = await login(server, "troca@exemplo.test", { senha: "segredo123" });
      expect((await esqueci("TROCA@exemplo.test")).status).toBe(202);
      const msg = await ultimo("troca@exemplo.test", "Redefinição de senha");
      expect(msg.codigo).toMatch(/^\d{6}$/);
      expect(msg.links[0]).toMatch(/\/redefinir-senha\?token=[\w-]+$/);
      expect(msg.corpo_texto).toContain("15 minutos");

      const r = await redefinir({
        email: "troca@exemplo.test",
        codigo: msg.codigo,
        nova_senha: "novaSenha9",
      });
      expect(r.status).toBe(200);
      expect(r.body).toEqual({ email: "troca@exemplo.test" });

      expect(
        (
          await request(server)
            .post("/api/auth/login")
            .send({ usuario: "troca@exemplo.test", senha: "segredo123" })
        ).status,
      ).toBe(401);
      await login(server, "troca@exemplo.test", { senha: "novaSenha9" });
      const me = await request(server)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${antes.accessToken}`);
      expect(me.status).toBe(401);
      const s = await app
        .get(PrismaService)
        .testSession.findUniqueOrThrow({ where: { id: antes.sessionId } });
      expect(s.revokeReason).toBe("senha_alterada");
      expect((await caixa("troca@exemplo.test")).map((m) => m.assunto)).toContain("Sua senha foi alterada");
    });

    it("por link, e o código não vale duas vezes", async () => {
      await contaAtiva("link@exemplo.test");
      await esqueci("link@exemplo.test");
      const msg = await ultimo("link@exemplo.test", "Redefinição de senha");
      const token = new URL(msg.links[0]!).searchParams.get("token");
      expect((await redefinir({ token, nova_senha: "novaSenha9" })).status).toBe(200);
      expect((await redefinir({ token, nova_senha: "outraSenha9" })).status).toBe(422);
    });

    it("novo pedido invalida o anterior", async () => {
      await contaAtiva("dois@exemplo.test");
      await esqueci("dois@exemplo.test");
      const primeiro = await ultimo("dois@exemplo.test", "Redefinição de senha");
      await esqueci("dois@exemplo.test");
      const r = await redefinir({
        email: "dois@exemplo.test",
        codigo: primeiro.codigo,
        nova_senha: "novaSenha9",
      });
      const segundo = (await caixa("dois@exemplo.test")).filter(
        (m) => m.assunto === "Redefinição de senha",
      )[0]!;
      if (segundo.codigo !== primeiro.codigo) {
        expect(r.status).toBe(422);
        expect(r.body.detail).toBe("Código inválido ou expirado.");
      }
      const ok = await redefinir({
        email: "dois@exemplo.test",
        codigo: segundo.codigo,
        nova_senha: "novaSenha9",
      });
      expect(ok.status).toBe(200);
    });

    it("nova senha fraca → 422 no campo nova_senha", async () => {
      await contaAtiva("fraca@exemplo.test");
      await esqueci("fraca@exemplo.test");
      const msg = await ultimo("fraca@exemplo.test", "Redefinição de senha");
      const r = await redefinir({ email: "fraca@exemplo.test", codigo: msg.codigo, nova_senha: "semnumero" });
      expect(r.status).toBe(422);
      expect((r.body.errors as { campo: string }[]).map((e) => e.campo)).toContain("nova_senha");
    });

    it("conta comum: 14 min ainda vale, 15 min já não", async () => {
      await contaAtiva("prazo@exemplo.test");
      await contaAtiva("vencido@exemplo.test");
      await esqueci("prazo@exemplo.test");
      await esqueci("vencido@exemplo.test");
      await avancarConta("prazo@exemplo.test", 14);
      await avancarConta("vencido@exemplo.test", 15);
      const a = await ultimo("prazo@exemplo.test", "Redefinição de senha");
      const b = await ultimo("vencido@exemplo.test", "Redefinição de senha");
      expect(
        (await redefinir({ email: "prazo@exemplo.test", codigo: a.codigo, nova_senha: "novaSenha9" })).status,
      ).toBe(200);
      expect(
        (await redefinir({ email: "vencido@exemplo.test", codigo: b.codigo, nova_senha: "novaSenha9" }))
          .status,
      ).toBe(422);
    });

    it(`AUTH_CODIGO_RESET_EXPIRA_CEDO ${bugsLigados ? "ligado" : "desligado"} numa conta @auth-bug.test`, async () => {
      await contaAtiva("cedo@auth-bug.test");
      await esqueci("cedo@auth-bug.test");
      const msg = await ultimo("cedo@auth-bug.test", "Redefinição de senha");
      expect(msg.corpo_texto).toContain("15 minutos");
      await avancarConta("cedo@auth-bug.test", 6);
      const r = await redefinir({
        email: "cedo@auth-bug.test",
        codigo: msg.codigo,
        nova_senha: "novaSenha9",
      });
      expect(r.status).toBe(bugsLigados ? 422 : 200);
    });

    it("usuário de teste não tem recuperação: 202 e nenhum e-mail", async () => {
      expect((await esqueci("qa_user@exemplo.test")).status).toBe(202);
      expect(await caixa("qa_user@exemplo.test")).toEqual([]);
    });
  });
}

suite("recuperação de senha com bugs ligados", {}, true);
suite("recuperação de senha com BUGS_ENABLED=false", { BUGS_ENABLED: "false" }, false);
