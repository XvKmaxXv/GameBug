import { describe, expect, it } from "vitest";
import { reproduceText } from "../../src/admin/reproduce";

describe("reproduceText", () => {
  it.each([
    [
      { tipo_usuario: "chaos", usuario: "chaos_user", seed: "cat-0005", contaComBugs: false },
      "Entre como `chaos_user` com a seed `cat-0005`.",
    ],
    [
      { tipo_usuario: "incident", usuario: "unstable_user", seed: "abc123", contaComBugs: false },
      "Entre como `unstable_user` com a seed `abc123`. A seed sorteia só os incidentes de surpresa; " +
        "este usuário não tem bugs.",
    ],
    [
      { tipo_usuario: "qa", usuario: "qa_user", seed: null, contaComBugs: false },
      "Entre como `qa_user`. Ele não tem bugs: é a referência.",
    ],
    [
      { tipo_usuario: "fixed", usuario: "checkout_bug_user", seed: null, contaComBugs: false },
      "Esta sessão não tem seed; os bugs vêm do pacote fixo do usuário.",
    ],
    [
      { tipo_usuario: "proprio", usuario: "cenario_8", seed: null, contaComBugs: false },
      "Entre como `cenario_8`. Esta sessão não tem seed; os bugs vêm do pacote do usuário " +
        "(uma mudança no pacote vale no próximo login).",
    ],
    [
      { tipo_usuario: "conta", usuario: "ana@auth-bug.test", seed: null, contaComBugs: true },
      "Entre com a conta `ana@auth-bug.test`. Contas do domínio `@auth-bug.test` recebem os bugs de " +
        "autenticação; não há seed.",
    ],
    [
      { tipo_usuario: "conta", usuario: "ana@exemplo.test", seed: null, contaComBugs: false },
      "Entre com a conta `ana@exemplo.test`. Contas fora do domínio `@auth-bug.test` não têm bugs; " +
        "não há seed.",
    ],
  ] as const)("%o", (entrada, texto) => {
    expect(reproduceText(entrada)).toBe(texto);
  });
});
