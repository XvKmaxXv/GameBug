import type { INestApplication } from "@nestjs/common";
import { SEED_REGEX } from "@gamebug/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { BugCatalog, CATALOG } from "../../src/bugs/catalog";
import { BUG_CATALOG, BUG_PACKS } from "../../src/bugs/bugs.module";
import { draw } from "../../src/bugs/engine";
import { REAL_NOW } from "../../src/common/real-now";
import { surpriseSchedule } from "../../src/incidents/schedule";
import { PrismaService } from "../../src/prisma/prisma.service";
import { InvalidSeedError, UnknownProfileError } from "../../src/sessions/errors";
import { SessionsService } from "../../src/sessions/sessions.service";
import { createTestApp } from "../helpers/create-test-app";
import { EMPTY_PACKS, truncateAll } from "../helpers/db";

const catalogo = new BugCatalog();
for (const code of ["BUG_A", "BUG_B", "BUG_C", "BUG_D", "BUG_E", "BUG_F", "BUG_G"]) {
  catalogo.register({
    code,
    area: "teste",
    type: "funcional",
    severity: "baixa",
    description: `Bug de teste ${code}`,
    symptom: `Teste: sintoma ${code}`,
    frontend: false,
    scope: "sessao",
  });
}
const packsDeTeste = { ...EMPTY_PACKS, checkout: ["BUG_B", "BUG_A"] };

describe("SessionsService", () => {
  let app: INestApplication;
  let svc: SessionsService;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp({
      env: { CHAOS_BUG_COUNT: "3" },
      configure: (b) =>
        b.overrideProvider(BUG_CATALOG).useValue(catalogo).overrideProvider(BUG_PACKS).useValue(packsDeTeste),
    });
    svc = app.get(SessionsService);
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(prisma));

  it("qa_user sem bugs", async () => expect((await svc.create("qa_user")).activeBugs).toEqual([]));

  it("unstable_user sem bugs fixos", async () =>
    expect((await svc.create("unstable_user")).activeBugs).toEqual([]));

  it("fixo recebe o pacote ordenado", async () =>
    expect((await svc.create("checkout_bug_user")).activeBugs).toEqual(["BUG_A", "BUG_B"]));

  it("chaos com seed reproduz", async () => {
    const a = await svc.create("chaos_user", "abc123");
    const b = await svc.create("chaos_user", "abc123");
    expect(a.activeBugs).toEqual(b.activeBugs);
    expect(a.activeBugs).toEqual(draw("abc123", catalogo.codes(), 3));
    expect(a.activeBugs).toHaveLength(3);
    expect(a.seed).toBe("abc123");
    expect(a.id).not.toBe(b.id);
  });

  it("chaos sem seed gera e grava uma seed válida", async () => {
    const s = await svc.create("chaos_user");
    expect(s.seed).not.toBeNull();
    expect(SEED_REGEX.test(s.seed!)).toBe(true);
    expect(s.activeBugs).toEqual(draw(s.seed!, catalogo.codes(), 3));
  });

  it("seed ignorada fora do chaos", async () => expect((await svc.create("qa_user", "abc")).seed).toBeNull());

  it("seed inválida no chaos", async () =>
    await expect(svc.create("chaos_user", "a b")).rejects.toBeInstanceOf(InvalidSeedError));

  it("perfil desconhecido", async () =>
    await expect(svc.create("fulano")).rejects.toBeInstanceOf(UnknownProfileError));

  it.each(["constructor", "__proto__", "toString", "hasOwnProperty"])(
    "nome de propriedade do Object (%s) não é perfil",
    async (nome) => await expect(svc.create(nome)).rejects.toBeInstanceOf(UnknownProfileError),
  );

  it("nonce único por sessão, com 16 hexadecimais", async () => {
    const a = await svc.create("qa_user");
    const b = await svc.create("qa_user");
    expect(a.nonce).toMatch(/^[0-9a-f]{16}$/);
    expect(a.nonce).not.toBe(b.nonce);
  });

  it("a sessão fica gravada no banco", async () => {
    const s = await svc.create("checkout_bug_user");
    const gravada = await prisma.testSession.findUniqueOrThrow({ where: { id: s.id } });
    expect(gravada).toMatchObject({
      username: "checkout_bug_user",
      activeBugs: ["BUG_A", "BUG_B"],
      clockOffsetSeconds: 0,
    });
  });

  it("evento usa o relógio da sessão", async () => {
    const s = await svc.setClockOffset((await svc.create("qa_user")).id, 2 * 86400);
    const antes = Date.now();
    const ev = await svc.recordEvent(s, "visita", "catalogo", { pagina: 1 });
    const esperado = antes + 2 * 86400 * 1000;
    expect(Math.abs(ev.at.getTime() - esperado)).toBeLessThan(5000);
    expect(ev).toMatchObject({ kind: "visita", area: "catalogo", data: { pagina: 1 } });
  });

  it("touch atualiza o lastSeenAt com a hora real", async () => {
    const s = await svc.create("qa_user");
    await prisma.testSession.update({
      where: { id: s.id },
      data: { lastSeenAt: new Date("2020-01-01T00:00:00Z") },
    });
    await svc.touch(s.id);
    const depois = await prisma.testSession.findUniqueOrThrow({ where: { id: s.id } });
    expect(Math.abs(depois.lastSeenAt.getTime() - Date.now())).toBeLessThan(5000);
  });

  it("o banco recusa deslocamento negativo do relógio (CHECK)", async () => {
    const s = await svc.create("qa_user");
    await expect(svc.setClockOffset(s.id, -1)).rejects.toThrow();
  });
});

describe("SessionsService com BUGS_ENABLED=false", () => {
  let app: INestApplication;
  let svc: SessionsService;

  beforeAll(async () => {
    app = await createTestApp({
      env: { BUGS_ENABLED: "false" },
      configure: (b) =>
        b.overrideProvider(BUG_CATALOG).useValue(catalogo).overrideProvider(BUG_PACKS).useValue(packsDeTeste),
    });
    svc = app.get(SessionsService);
    await truncateAll(app.get(PrismaService));
  });
  afterAll(async () => app.close());

  it("BUGS_ENABLED=false zera bugs", async () => {
    expect((await svc.create("checkout_bug_user")).activeBugs).toEqual([]);
    expect((await svc.create("chaos_user", "abc123")).activeBugs).toEqual([]);
  });
});

describe("SessionsService com o catálogo real", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp({ env: { CHAOS_BUG_COUNT: "5" } });
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(app.get(PrismaService)));

  it("chaos_user com catálogo real sorteia 5 dos 26 bugs de sessão", async () => {
    const s = await app.get(SessionsService).create("chaos_user", "qualquer");
    expect(s.activeBugs).toHaveLength(5);
    expect(s.activeBugs).toEqual(draw("qualquer", CATALOG.drawableCodes(), 5));
  });

  it("auth_bug_user recebe o pacote auth ordenado", async () => {
    const s = await app.get(SessionsService).create("auth_bug_user");
    expect(s.activeBugs).toEqual([
      "AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO",
      "AUTH_INATIVIDADE_IGNORADA",
      "AUTH_LOGOUT_NAO_REVOGA",
      "AUTH_RENOVACAO_INSTAVEL",
    ]);
  });
});

describe("SessionsService: agenda de surpresas na hora real injetada", () => {
  const T = new Date("2030-01-01T12:00:00.000Z");
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp({ configure: (b) => b.overrideProvider(REAL_NOW).useValue(() => new Date(T)) });
  });
  afterAll(async () => app.close());
  beforeEach(async () => truncateAll(app.get(PrismaService)));

  it("a agenda do unstable_user parte do REAL_NOW, e não do relógio do sistema", async () => {
    const s = await app.get(SessionsService).create("unstable_user", "inc-01");
    const agenda = await app.get(PrismaService).sessionIncident.findMany({ where: { sessionId: s.id } });
    expect(agenda.length).toBeGreaterThan(0);
    const esperada = surpriseSchedule("inc-01", "unstable", T);
    const inicios = (xs: { inicio: Date }[]) => xs.map((x) => x.inicio.getTime()).sort((a, b) => a - b);
    expect(inicios(agenda)).toEqual(inicios(esperada));
    expect(Math.min(...inicios(agenda))).toBeGreaterThan(T.getTime());
  });
});
