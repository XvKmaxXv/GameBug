import { randomBytes, randomInt } from "node:crypto";
import { HttpStatus, Injectable } from "@nestjs/common";
import type { Account, EmailCodeKind } from "@prisma/client";
import { now } from "../clock/clock";
import { ProblemException } from "../common/problem-details.filter";
import { PrismaService } from "../prisma/prisma.service";

export const CODIGO_INVALIDO = "Código inválido ou expirado.";

/** Hora do relógio da conta (prazos dos e-mails). */
export const accountNow = (account: Pick<Account, "clockOffsetSeconds">, realNow?: Date) =>
  now({ clockOffsetSeconds: account.clockOffsetSeconds }, realNow);

/** Códigos de 6 dígitos + link dos e-mails de confirmação e de recuperação. */
@Injectable()
export class EmailCodes {
  constructor(private readonly prisma: PrismaService) {}

  /** Cria um código novo e invalida os anteriores do mesmo tipo. `minutes` conta no relógio da conta. */
  async create(
    account: Account,
    kind: EmailCodeKind,
    minutes: number,
  ): Promise<{ code: string; linkToken: string }> {
    await this.prisma.emailCode.updateMany({
      where: { accountId: account.id, kind, usedAt: null, invalidatedAt: null },
      data: { invalidatedAt: new Date() },
    });
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const linkToken = randomBytes(32).toString("base64url");
    await this.prisma.emailCode.create({
      data: {
        accountId: account.id,
        kind,
        code,
        linkToken,
        expiresAt: new Date(accountNow(account).getTime() + minutes * 60_000),
      },
    });
    return { code, linkToken };
  }

  /**
   * Consome um código (conta + código) ou um link (token). Errado, usado, substituído ou vencido no
   * relógio da conta → 422 "Código inválido ou expirado.". Devolve a conta dona do código.
   */
  async consume(
    input: { account: Account | null; code: string } | { linkToken: string },
    kind: EmailCodeKind,
  ): Promise<Account> {
    const invalido = () => new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, CODIGO_INVALIDO);
    const row =
      "linkToken" in input
        ? await this.prisma.emailCode.findUnique({
            where: { linkToken: input.linkToken },
            include: { account: true },
          })
        : input.account
          ? await this.prisma.emailCode.findFirst({
              where: {
                accountId: input.account.id,
                kind,
                code: input.code,
                usedAt: null,
                invalidatedAt: null,
              },
              orderBy: { createdAt: "desc" },
              include: { account: true },
            })
          : null;
    if (!row || row.kind !== kind || row.usedAt || row.invalidatedAt) throw invalido();
    if (row.expiresAt.getTime() <= accountNow(row.account).getTime()) throw invalido();
    const { count } = await this.prisma.emailCode.updateMany({
      where: { id: row.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (count === 0) throw invalido();
    return row.account;
  }
}
