import { describe, expect, it } from "vitest";
import { accountBugCodes, AUTH_BUG_DOMAIN, isActive } from "../../src/bugs/active";
import { CATALOG } from "../../src/bugs/catalog";
import { AUTH_BUGS } from "../../src/bugs/definitions/auth";
import { PACKS } from "../../src/bugs/packs";

const SESSAO = [
  "AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO",
  "AUTH_INATIVIDADE_IGNORADA",
  "AUTH_LOGOUT_NAO_REVOGA",
  "AUTH_RENOVACAO_INSTAVEL",
];
const CONTA = ["AUTH_CODIGO_RESET_EXPIRA_CEDO", "AUTH_EMAIL_DUPLICADO"];

describe("bugs de autenticação", () => {
  it("6 bugs de autenticação com sintomas da tabela", () => {
    expect(AUTH_BUGS.map((b) => b.code).sort()).toEqual([...CONTA, ...SESSAO].sort());
    const sintomas = Object.fromEntries(AUTH_BUGS.map((b) => [b.code, b.symptom]));
    expect(sintomas).toEqual({
      AUTH_LOGOUT_NAO_REVOGA: "Logout: sessão continua válida",
      AUTH_INATIVIDADE_IGNORADA: "Sessão: inatividade não desloga",
      AUTH_RENOVACAO_INSTAVEL: "Sessão: renovação falha de vez em quando",
      AUTH_CODIGO_RESET_EXPIRA_CEDO: "Senha: código de recuperação expira antes do prazo",
      AUTH_EMAIL_DUPLICADO: "Cadastro: e-mail duplicado aceito",
      AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO: "Login: aviso de sessão expirada não é anunciado",
    });
    for (const b of AUTH_BUGS) expect(b.area).toBe("autenticacao");
  });

  it("escopo, frontend e presentationId", () => {
    const porCodigo = Object.fromEntries(AUTH_BUGS.map((b) => [b.code, b]));
    for (const c of SESSAO) expect(porCodigo[c]?.scope).toBe("sessao");
    for (const c of CONTA) expect(porCodigo[c]?.scope).toBe("conta");
    const frontend = AUTH_BUGS.filter((b) => b.frontend).map((b) => b.code);
    expect(frontend).toEqual(["AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO"]);
    expect(porCodigo["AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO"]?.presentationId).toBe("5c1e9a07d3b24f68");
  });

  it("estão no catálogo global, e só os de sessão são sorteáveis", () => {
    for (const c of [...SESSAO, ...CONTA]) expect(CATALOG.get(c)).toBeDefined();
    for (const c of SESSAO) expect(CATALOG.drawableCodes()).toContain(c);
    for (const c of CONTA) expect(CATALOG.drawableCodes()).not.toContain(c);
  });

  it("PACKS.auth tem os 4 de sessão", () => expect([...PACKS.auth].sort()).toEqual(SESSAO));

  it("accountBugCodes pelo domínio, sem diferenciar maiúsculas", () => {
    expect(AUTH_BUG_DOMAIN).toBe("@auth-bug.test");
    expect(accountBugCodes("Ana@Auth-Bug.test", { BUGS_ENABLED: true })).toEqual(CONTA);
    expect(accountBugCodes(" ana@auth-bug.test ", { BUGS_ENABLED: true })).toEqual(CONTA);
    expect(accountBugCodes("ana@exemplo.test", { BUGS_ENABLED: true })).toEqual([]);
    expect(accountBugCodes("ana@auth-bug.test.com", { BUGS_ENABLED: true })).toEqual([]);
    expect(accountBugCodes("ana@auth-bug.test", { BUGS_ENABLED: false })).toEqual([]);
  });

  it("isActive olha a lista de bugs ativos e o BUGS_ENABLED", () => {
    const on = { BUGS_ENABLED: true };
    expect(isActive({ activeBugs: ["AUTH_LOGOUT_NAO_REVOGA"] }, "AUTH_LOGOUT_NAO_REVOGA", on)).toBe(true);
    expect(isActive({ activeBugs: [] }, "AUTH_LOGOUT_NAO_REVOGA", on)).toBe(false);
    expect(
      isActive({ activeBugs: ["AUTH_LOGOUT_NAO_REVOGA"] }, "AUTH_LOGOUT_NAO_REVOGA", { BUGS_ENABLED: false }),
    ).toBe(false);
  });
});
