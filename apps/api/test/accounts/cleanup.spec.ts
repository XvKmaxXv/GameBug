import type { INestApplication } from "@nestjs/common";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CleanupService } from "../../src/accounts/cleanup.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";

const DIA = 86400_000;

describe("limpeza de contas pendentes e e-mails antigos", () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(prisma));

  it("pendente com 8 dias some; ativa com 8 dias fica; pendente com 6 dias fica", async () => {
    const agora = new Date();
    const conta = (email: string, status: "pendente" | "ativa", dias: number) =>
      prisma.account.create({
        data: {
          email,
          name: "X",
          passwordHash: "h",
          status,
          activeBugs: [],
          createdAt: new Date(agora.getTime() - dias * DIA),
        },
      });
    await conta("velha-pendente@exemplo.test", "pendente", 8);
    await conta("velha-ativa@exemplo.test", "ativa", 8);
    await conta("nova-pendente@exemplo.test", "pendente", 6);
    const email = (to: string, dias: number) =>
      prisma.inboxMessage.create({
        data: {
          to,
          toLower: to,
          subject: "s",
          bodyText: "t",
          bodyHtml: "h",
          links: [],
          sentAt: agora,
          createdAt: new Date(agora.getTime() - dias * DIA),
        },
      });
    await email("velho@exemplo.test", 8);
    await email("novo@exemplo.test", 6);

    await app.get(CleanupService).run(agora);

    expect((await prisma.account.findMany()).map((a) => a.email).sort()).toEqual([
      "nova-pendente@exemplo.test",
      "velha-ativa@exemplo.test",
    ]);
    expect((await prisma.inboxMessage.findMany()).map((m) => m.to)).toEqual(["novo@exemplo.test"]);
  });
});
