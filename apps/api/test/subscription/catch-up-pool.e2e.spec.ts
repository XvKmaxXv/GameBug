import type { INestApplication } from "@nestjs/common";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SLEEP, type Sleep } from "../../src/common/sleep";
import { IncidentsService } from "../../src/incidents/incidents.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { SandboxRegistry } from "../../src/sandbox/sandbox.registry";
import { SubscriptionService } from "../../src/subscription/subscription.service";
import { createTestApp, testEnv } from "../helpers/create-test-app";
import { testDatabaseUrl, truncateAll } from "../helpers/db";
import { login } from "../helpers/login";
import { CARTAO, cliente } from "./helpers";

const seg = (s: number) => new Date(Date.now() + s * 1000);

describe("cobranças seguras durante incidentes (chargesHeld)", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let incidents: IncidentsService;
  let sessionId: string;

  const incidente = (data: { tipo: string; avisoEm?: Date; inicio: Date; fim: Date; encerradoEm?: Date }) =>
    prisma.sessionIncident.create({ data: { sessionId, origem: "comando", ...data } });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    incidents = app.get(IncidentsService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => {
    await truncateAll(prisma);
    sessionId = (await login(app.getHttpServer(), "qa_user")).sessionId;
  });

  it("sem incidente: não segura", async () => {
    expect(await incidents.chargesHeld(sessionId)).toBe(false);
  });

  it.each(["pagamento_fora", "fora_do_ar", "manutencao"])("%s em andamento: segura", async (tipo) => {
    await incidente({ tipo, inicio: seg(-5), fim: seg(30) });
    expect(await incidents.chargesHeld(sessionId)).toBe(true);
  });

  it.each(["lentidao", "queda_conexao"])("%s em andamento: não segura", async (tipo) => {
    await incidente({ tipo, inicio: seg(-5), fim: seg(30) });
    expect(await incidents.chargesHeld(sessionId)).toBe(false);
  });

  it("manutenção ainda no aviso: não segura", async () => {
    await incidente({ tipo: "manutencao", avisoEm: seg(-5), inicio: seg(10), fim: seg(40) });
    expect(await incidents.chargesHeld(sessionId)).toBe(false);
  });

  it("incidente encerrado ou já terminado: não segura", async () => {
    await incidente({ tipo: "fora_do_ar", inicio: seg(-60), fim: seg(-1) });
    await incidente({ tipo: "pagamento_fora", inicio: seg(-5), fim: seg(30), encerradoEm: seg(-1) });
    expect(await incidents.chargesHeld(sessionId)).toBe(false);
  });

  it("dentro de uma transação, com o cliente dela: vê o incidente gravado na mesma transação", async () => {
    const dentro = await prisma.$transaction(async (tx) => {
      await tx.sessionIncident.create({
        data: { sessionId, origem: "comando", tipo: "pagamento_fora", inicio: seg(-5), fim: seg(30) },
      });
      return incidents.chargesHeld(sessionId, tx);
    });
    expect(dentro).toBe(true);
  });
});

describe("alcance da assinatura com uma conexão só no pool", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let limitado: PrismaService;
  let assinatura: SubscriptionService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    // Uma conexão só: uma consulta fora da transação do alcance esperaria para sempre por ela.
    const env = testEnv({ DATABASE_URL: `${testDatabaseUrl()}?connection_limit=1&pool_timeout=2` });
    limitado = new PrismaService(env);
    await limitado.$connect();
    assinatura = new SubscriptionService(
      limitado,
      app.get(SandboxRegistry),
      env,
      app.get<Sleep>(SLEEP),
      new IncidentsService(limitado, () => new Date()),
    );
  });
  afterAll(async () => {
    await limitado.$disconnect();
    await app.close();
  });
  beforeEach(async () => truncateAll(prisma));

  async function assinado() {
    const qa = await login(app.getHttpServer(), "qa_user");
    const c = cliente(app.getHttpServer(), qa.accessToken);
    expect((await c.assinar({ plano: "basico", teste_gratis: false, cartao: CARTAO })).status).toBe(201);
    return qa.sessionId;
  }

  it("não pede uma segunda conexão do pool (a consulta dos incidentes usa a transação)", async () => {
    const sessionId = await assinado();
    const session = await prisma.testSession.findUniqueOrThrow({ where: { id: sessionId } });
    await expect(assinatura.catchUp(session)).resolves.toMatchObject({ status: "ativa" });
  });

  it("com o pagamento fora, a cobrança vencida espera; depois do incidente, cobra", async () => {
    const sessionId = await assinado();
    await prisma.testSession.update({ where: { id: sessionId }, data: { clockOffsetSeconds: 40 * 86_400 } });
    const session = await prisma.testSession.findUniqueOrThrow({ where: { id: sessionId } });
    const incidente = await prisma.sessionIncident.create({
      data: { sessionId, origem: "comando", tipo: "pagamento_fora", inicio: seg(-5), fim: seg(30) },
    });
    const antes = await prisma.subscriptionCharge.count({ where: { sessionId } });

    await assinatura.catchUp(session);
    expect(await prisma.subscriptionCharge.count({ where: { sessionId } })).toBe(antes);

    await prisma.sessionIncident.update({ where: { id: incidente.id }, data: { encerradoEm: seg(0) } });
    await assinatura.catchUp(session);
    expect(await prisma.subscriptionCharge.count({ where: { sessionId } })).toBeGreaterThan(antes);
  });
});
