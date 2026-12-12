import { describe, expect, it } from "vitest";
import { CATALOG } from "../../src/bugs/catalog";
import { RESILIENCE_BUGS } from "../../src/bugs/definitions/resilience";
import { PACKS } from "../../src/bugs/packs";

const FRONTEND = {
  INC_TELA_BRANCA: "7604bdcbdcdd1eb8",
  INC_SEM_RECUPERACAO: "2e2659d3746c7b95",
  NTF_TOAST_REPETIDO: "43abd80a4445cbc5",
  NTF_SEM_ANUNCIO: "6b9d0c73171aac80",
};

describe("bugs de notificações e incidentes", () => {
  it("12 bugs, todos sessao, com o sintoma do spec", () => {
    expect(RESILIENCE_BUGS).toHaveLength(12);
    for (const b of RESILIENCE_BUGS) {
      expect(b.scope).toBe("sessao");
      expect(b.symptom).toMatch(/^(Incidente|Notificações): /);
      expect(CATALOG.get(b.code)).toBeDefined();
    }
    expect(Object.fromEntries(RESILIENCE_BUGS.map((b) => [b.code, b.symptom]))).toEqual({
      INC_CARRINHO_PERDIDO: "Incidente: carrinho esvazia depois da queda",
      INC_RETRY_DUPLICA_PEDIDO: "Incidente: tentar de novo após queda cobra duas vezes",
      INC_STATUS_500: "Incidente: queda responde 500 em vez de 503",
      INC_PEDIDO_FANTASMA: "Incidente: pedido criado durante a queda do pagamento",
      INC_LENTIDAO_SEM_FIM: "Incidente: lentidão continua depois do fim",
      NTF_LIDA_NAO_PERSISTE: "Notificações: lida volta a não lida",
      NTF_AVISO_ATRASADO: "Notificações: aviso de aluguel chega depois do vencimento",
      NTF_IGNORA_PREFERENCIA: "Notificações: avisos chegam com a preferência desligada",
      INC_TELA_BRANCA: "Incidente: tela branca quando o site cai",
      INC_SEM_RECUPERACAO: "Incidente: site não volta sozinho depois da queda",
      NTF_TOAST_REPETIDO: "Notificações: toasts repetidos ao reconectar",
      NTF_SEM_ANUNCIO: "Notificações: avisos não são anunciados",
    });
  });

  it("áreas incidentes (INC_) e notificacoes (NTF_)", () => {
    for (const b of RESILIENCE_BUGS) {
      expect(b.area).toBe(b.code.startsWith("INC_") ? "incidentes" : "notificacoes");
    }
    expect(new Set(RESILIENCE_BUGS.map((b) => b.area))).toEqual(new Set(["incidentes", "notificacoes"]));
  });

  it("tipos e severidades da tabela do spec", () => {
    const pares = Object.fromEntries(RESILIENCE_BUGS.map((b) => [b.code, [b.type, b.severity]]));
    expect(pares).toEqual({
      INC_CARRINHO_PERDIDO: ["funcional", "alta"],
      INC_RETRY_DUPLICA_PEDIDO: ["funcional", "critica"],
      INC_STATUS_500: ["api", "media"],
      INC_PEDIDO_FANTASMA: ["funcional", "alta"],
      INC_LENTIDAO_SEM_FIM: ["desempenho", "media"],
      NTF_LIDA_NAO_PERSISTE: ["funcional", "media"],
      NTF_AVISO_ATRASADO: ["data", "alta"],
      NTF_IGNORA_PREFERENCIA: ["funcional", "media"],
      INC_TELA_BRANCA: ["visual", "critica"],
      INC_SEM_RECUPERACAO: ["funcional", "alta"],
      NTF_TOAST_REPETIDO: ["intermitente", "media"],
      NTF_SEM_ANUNCIO: ["acessibilidade", "media"],
    });
  });

  it("os 4 de frontend têm os presentationId do plano, distintos de todos os outros", () => {
    const front = RESILIENCE_BUGS.filter((b) => b.frontend);
    expect(Object.fromEntries(front.map((b) => [b.code, b.presentationId]))).toEqual(FRONTEND);
    for (const b of RESILIENCE_BUGS.filter((x) => !x.frontend)) expect(b.presentationId).toBeUndefined();
    const todos = CATALOG.all()
      .filter((b) => b.presentationId)
      .map((b) => b.presentationId);
    expect(new Set(todos).size).toBe(todos.length);
  });

  it("pacote resilience = os 12", () => {
    expect([...PACKS.resilience].sort()).toEqual(RESILIENCE_BUGS.map((b) => b.code).sort());
  });

  it("o catálogo sorteável tem 74", () => expect(CATALOG.drawableCodes()).toHaveLength(74));
});
