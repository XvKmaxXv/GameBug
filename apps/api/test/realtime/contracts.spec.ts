import {
  INCIDENT_TYPES,
  MSG_FORA_DO_AR,
  MSG_MANUTENCAO,
  MSG_PAGAMENTO_FORA,
  NOTIFICATION_TYPES,
  incidentCreateSchema,
} from "@gamebug/shared";
import { describe, expect, it } from "vitest";

function issuePaths(input: unknown): string[] {
  const r = incidentCreateSchema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
}

describe("incidentCreateSchema", () => {
  it("aplica os padrões da lentidão", () => {
    expect(incidentCreateSchema.parse({ tipo: "lentidao" })).toEqual({
      tipo: "lentidao",
      segundos: 30,
      aviso_segundos: null,
      atraso_ms: 3000,
    });
  });

  it("aplica o aviso padrão da manutenção", () => {
    expect(incidentCreateSchema.parse({ tipo: "manutencao" })).toEqual({
      tipo: "manutencao",
      segundos: 30,
      aviso_segundos: 30,
      atraso_ms: null,
    });
  });

  it("aceita valores informados nos limites", () => {
    expect(
      incidentCreateSchema.parse({ tipo: "manutencao", segundos: 600, aviso_segundos: 0 }),
    ).toMatchObject({
      segundos: 600,
      aviso_segundos: 0,
    });
    expect(incidentCreateSchema.parse({ tipo: "lentidao", segundos: 1, atraso_ms: 10000 })).toMatchObject({
      segundos: 1,
      atraso_ms: 10000,
    });
    expect(incidentCreateSchema.parse({ tipo: "queda_conexao" })).toEqual({
      tipo: "queda_conexao",
      segundos: 30,
      aviso_segundos: null,
      atraso_ms: null,
    });
  });

  it("rejeita campo que não vale para o tipo, no próprio campo", () => {
    expect(issuePaths({ tipo: "fora_do_ar", atraso_ms: 1000 })).toEqual(["atraso_ms"]);
    expect(issuePaths({ tipo: "lentidao", aviso_segundos: 10 })).toEqual(["aviso_segundos"]);
    expect(issuePaths({ tipo: "pagamento_fora", aviso_segundos: 10, atraso_ms: 1000 })).toEqual([
      "aviso_segundos",
      "atraso_ms",
    ]);
  });

  it("rejeita segundos fora de 1 a 600", () => {
    expect(issuePaths({ tipo: "fora_do_ar", segundos: 0 })).toEqual(["segundos"]);
    expect(issuePaths({ tipo: "fora_do_ar", segundos: 601 })).toEqual(["segundos"]);
    expect(issuePaths({ tipo: "fora_do_ar", segundos: 1.5 })).toEqual(["segundos"]);
  });

  it("rejeita aviso_segundos fora de 0 a 300 e atraso_ms fora de 500 a 10000", () => {
    expect(issuePaths({ tipo: "manutencao", aviso_segundos: 301 })).toEqual(["aviso_segundos"]);
    expect(issuePaths({ tipo: "manutencao", aviso_segundos: -1 })).toEqual(["aviso_segundos"]);
    expect(issuePaths({ tipo: "lentidao", atraso_ms: 499 })).toEqual(["atraso_ms"]);
    expect(issuePaths({ tipo: "lentidao", atraso_ms: 10001 })).toEqual(["atraso_ms"]);
  });

  it("exige tipo válido e rejeita campo desconhecido", () => {
    expect(issuePaths({})).toEqual(["tipo"]);
    expect(issuePaths({ tipo: "meteoro" })).toEqual(["tipo"]);
    expect(incidentCreateSchema.safeParse({ tipo: "fora_do_ar", extra: 1 }).success).toBe(false);
  });
});

describe("constantes de tempo real", () => {
  it("tem os 5 tipos de incidente e as 9 notificações", () => {
    expect(INCIDENT_TYPES).toHaveLength(5);
    expect(NOTIFICATION_TYPES).toHaveLength(9);
  });

  it("tem as mensagens fixas do 503", () => {
    expect(MSG_FORA_DO_AR).toBe("O GameBug está fora do ar no momento. Tente de novo em instantes.");
    expect(MSG_MANUTENCAO).toBe("Estamos em manutenção. Voltamos em instantes.");
    expect(MSG_PAGAMENTO_FORA).toBe("O pagamento está indisponível no momento. Tente de novo em instantes.");
  });
});
