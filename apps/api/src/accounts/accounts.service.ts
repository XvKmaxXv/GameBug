import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { AccountStatusResponse, ConfirmRequest, RegisterRequest } from "@gamebug/shared";
import type { Account } from "@prisma/client";
import { accountBugCodes, isActive } from "../bugs/active";
import { ProblemException } from "../common/problem-details.filter";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { hashPassword } from "../auth/passwords";
import { InboxService } from "../inbox/inbox.service";
import { PrismaService } from "../prisma/prisma.service";
import { accountNow, EmailCodes } from "./email-codes";
import { confirmacaoEmail, type EmailContent, novoCodigoEmail } from "./emails";

export const EMAIL_JA_CADASTRADO = "Este e-mail já está cadastrado.";
/** Validade do código de confirmação, em minutos no relógio da conta. */
export const CONFIRMACAO_MINUTOS = 24 * 60;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    private readonly codes: EmailCodes,
    private readonly inbox: InboxService,
  ) {}

  /** Conta pelo e-mail: exatamente como digitado (contas do bug de e-mail duplicado), senão normalizado. */
  async findByEmail(email: string): Promise<Account | null> {
    return (
      (await this.prisma.account.findUnique({ where: { email: email.trim() } })) ??
      (await this.prisma.account.findUnique({ where: { email: normalizeEmail(email) } }))
    );
  }

  async register(input: RegisterRequest, origin: string): Promise<AccountStatusResponse> {
    const activeBugs = accountBugCodes(input.email, this.env);
    // ⚠️ Bug proposital (AUTH_EMAIL_DUPLICADO): o e-mail é gravado sem normalizar as maiúsculas.
    const email = isActive({ activeBugs }, "AUTH_EMAIL_DUPLICADO", this.env)
      ? input.email.trim()
      : normalizeEmail(input.email);
    if (await this.prisma.account.findUnique({ where: { email } })) {
      throw new ProblemException(HttpStatus.CONFLICT, EMAIL_JA_CADASTRADO);
    }
    const account = await this.prisma.account
      .create({
        data: {
          email,
          name: input.nome.trim(),
          passwordHash: await hashPassword(input.senha),
          status: "pendente",
          activeBugs,
        },
      })
      .catch((e: unknown) => {
        // Dois cadastros simultâneos do mesmo e-mail: o índice único decide.
        if ((e as { code?: string }).code === "P2002") {
          throw new ProblemException(HttpStatus.CONFLICT, EMAIL_JA_CADASTRADO);
        }
        throw e;
      });
    await this.sendCode(account, origin, confirmacaoEmail);
    return { email: account.email, status: "pendente" };
  }

  async confirm(input: ConfirmRequest): Promise<AccountStatusResponse> {
    // O schema garante: token, ou e-mail + código.
    const target =
      input.token !== undefined
        ? { linkToken: input.token }
        : { account: await this.findByEmail(input.email!), code: input.codigo! };
    const account = await this.codes.consume(target, "confirmacao");
    const ativa = await this.prisma.account.update({
      where: { id: account.id },
      data: { status: "ativa", confirmedAt: account.confirmedAt ?? new Date() },
    });
    return { email: ativa.email, status: "ativa" };
  }

  /** Reenvia o código de confirmação de uma conta pendente. Sem conta (ou já ativa), não faz nada. */
  async resend(email: string, origin: string): Promise<void> {
    const account = await this.findByEmail(email);
    if (account?.status === "pendente") await this.sendCode(account, origin, novoCodigoEmail);
  }

  private async sendCode(
    account: Account,
    origin: string,
    template: (nome: string, code: string, link: string) => EmailContent,
  ): Promise<void> {
    const { code, linkToken } = await this.codes.create(account, "confirmacao", CONFIRMACAO_MINUTOS);
    const content = template(account.name, code, `${origin}/confirmar?token=${linkToken}`);
    await this.inbox.send({ ...content, to: account.email, sentAt: accountNow(account) });
  }
}
