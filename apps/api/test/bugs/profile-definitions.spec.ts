import { describe, expect, it } from "vitest";
import { CATALOG } from "../../src/bugs/catalog";
import { PROFILE_BUGS } from "../../src/bugs/definitions/profile";
import { PACKS } from "../../src/bugs/packs";

const FRONTEND = {
  PRF_JOGO_TROCADO_NO_IFRAME: "11c165c5d5a9db04",
  PRF_ARRASTAR_SEM_TECLADO: "fadf36623d9ce194",
  PRF_REMOVE_ITEM_ERRADO: "29d902a8d626f81d",
  PRF_HISTORICO_TRANSBORDA: "8abdcd97eaec7fea",
};

describe("bugs da área do usuário", () => {
  it("12 bugs do perfil, todos sessao, com o sintoma do spec", () => {
    expect(PROFILE_BUGS).toHaveLength(12);
    for (const b of PROFILE_BUGS) {
      expect(b.area).toBe("profile");
      expect(b.scope).toBe("sessao");
      expect(b.symptom).toMatch(/^(Lista de desejos|Perfil|Histórico|Jogar): /);
      expect(CATALOG.get(b.code)).toBeDefined();
    }
    expect(Object.fromEntries(PROFILE_BUGS.map((b) => [b.code, b.symptom]))).toEqual({
      PRF_ORDEM_NAO_SALVA: "Lista de desejos: nova ordem não é salva",
      PRF_AVATAR_SEM_LIMITE: "Perfil: foto acima do limite é aceita",
      PRF_PREFERENCIA_NAO_PERSISTE: "Perfil: preferência de ofertas não fica salva",
      PRF_HISTORICO_VALOR_TEXTO: "Histórico: ordenação por valor errada",
      PRF_HISTORICO_PAGINA_REPETE: "Histórico: página seguinte repete um item",
      PRF_NOME_UM_CARACTERE: "Perfil: nome de exibição curto demais é aceito",
      PRF_DESEJO_DUPLICADO: "Lista de desejos: o mesmo jogo entra duas vezes",
      PRF_PROMO_IGNORADA: "Lista de desejos: preço sem a promoção",
      PRF_JOGO_TROCADO_NO_IFRAME: "Jogar: o jogo aberto é outro",
      PRF_ARRASTAR_SEM_TECLADO: "Lista de desejos: não dá para reordenar pelo teclado",
      PRF_REMOVE_ITEM_ERRADO: "Lista de desejos: remover tira outro jogo",
      PRF_HISTORICO_TRANSBORDA: "Histórico: tabela estoura a tela no celular",
    });
    expect(new Set(PROFILE_BUGS.map((b) => b.symptom)).size).toBe(12);
    expect(new Set(PROFILE_BUGS.map((b) => b.code)).size).toBe(12);
  });

  it("tipos e severidades da tabela do spec", () => {
    const pares = Object.fromEntries(PROFILE_BUGS.map((b) => [b.code, [b.type, b.severity]]));
    expect(pares).toEqual({
      PRF_ORDEM_NAO_SALVA: ["funcional", "alta"],
      PRF_AVATAR_SEM_LIMITE: ["validacao", "media"],
      PRF_PREFERENCIA_NAO_PERSISTE: ["funcional", "media"],
      PRF_HISTORICO_VALOR_TEXTO: ["calculo", "media"],
      PRF_HISTORICO_PAGINA_REPETE: ["api", "alta"],
      PRF_NOME_UM_CARACTERE: ["validacao", "baixa"],
      PRF_DESEJO_DUPLICADO: ["funcional", "media"],
      PRF_PROMO_IGNORADA: ["calculo", "media"],
      PRF_JOGO_TROCADO_NO_IFRAME: ["visual", "alta"],
      PRF_ARRASTAR_SEM_TECLADO: ["acessibilidade", "media"],
      PRF_REMOVE_ITEM_ERRADO: ["funcional", "alta"],
      PRF_HISTORICO_TRANSBORDA: ["visual", "baixa"],
    });
  });

  it("os 4 de frontend têm os presentationId do plano, distintos de todos os outros", () => {
    const front = PROFILE_BUGS.filter((b) => b.frontend);
    expect(Object.fromEntries(front.map((b) => [b.code, b.presentationId]))).toEqual(FRONTEND);
    for (const b of PROFILE_BUGS.filter((x) => !x.frontend)) expect(b.presentationId).toBeUndefined();
    const todos = CATALOG.all()
      .filter((b) => b.presentationId)
      .map((b) => b.presentationId);
    expect(new Set(todos).size).toBe(todos.length);
  });

  it("pacote profile = os 12", () => {
    expect([...PACKS.profile].sort()).toEqual(PROFILE_BUGS.map((b) => b.code).sort());
  });

  it("o catálogo sorteável tem 74", () => expect(CATALOG.drawableCodes()).toHaveLength(74));
});
