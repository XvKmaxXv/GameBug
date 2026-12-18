import type { IncidentEvent } from "@gamebug/shared";
import { act, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { logado, ME_QA, renderComAuth } from "@/catalog/test-utils";
import { ComNotificacoes, lista } from "@/realtime/test-notifications";
import { mockApi } from "@/test/api";
import { FakeEventSource } from "@/test/event-source";
import { MaintenanceBanner } from "./MaintenanceBanner";

const AGORA = Date.parse("2026-12-12T15:00:00.000Z");

function evento(status: IncidentEvent["status"], inicioEmS = 30): IncidentEvent {
  return {
    status,
    tipo: "manutencao",
    aviso_em: new Date(AGORA).toISOString(),
    inicio: new Date(AGORA + inicioEmS * 1000).toISOString(),
    fim: new Date(AGORA + (inicioEmS + 30) * 1000).toISOString(),
  };
}

function montar() {
  mockApi({
    "GET /notifications": { status: 200, body: lista([]) },
    "GET /auth/me": { status: 200, body: ME_QA },
  });
  renderComAuth(
    <ComNotificacoes>
      <MaintenanceBanner />
    </ComNotificacoes>,
    logado,
  );
}

function incidente(e: IncidentEvent) {
  act(() => FakeEventSource.ultima()!.emit("incidente", e));
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("MaintenanceBanner", () => {
  test("manutenção avisada mostra a contagem até o início", () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"], now: AGORA });
    montar();
    expect(screen.queryByText(/Manutenção em/)).toBeNull();
    incidente(evento("avisado", 30));
    expect(screen.getByText("Manutenção em 30 s")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText("Manutenção em 29 s")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(29_000);
    });
    expect(screen.queryByText(/Manutenção em/)).toBeNull();
  });

  test("some quando a manutenção começa ou é encerrada", () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"], now: AGORA });
    montar();
    incidente(evento("avisado", 30));
    expect(screen.getByText("Manutenção em 30 s")).toBeInTheDocument();
    incidente(evento("em_andamento", 0));
    expect(screen.queryByText(/Manutenção em/)).toBeNull();

    incidente(evento("avisado", 20));
    expect(screen.getByText("Manutenção em 20 s")).toBeInTheDocument();
    incidente(evento("encerrado", 20));
    expect(screen.queryByText(/Manutenção em/)).toBeNull();
  });

  test("com a faixa na tela, a rolagem até um elemento para abaixo dela (scroll-padding-top)", () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"], now: AGORA });
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(36);
    montar();
    expect(document.documentElement.style.scrollPaddingTop).toBe("");
    incidente(evento("avisado", 30));
    expect(document.documentElement.style.scrollPaddingTop).toBe("36px");
    incidente(evento("em_andamento", 0));
    expect(document.documentElement.style.scrollPaddingTop).toBe("");
    vi.restoreAllMocks();
  });

  test("outros incidentes não mostram a faixa", () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"], now: AGORA });
    montar();
    incidente({ ...evento("em_andamento"), tipo: "fora_do_ar", aviso_em: null });
    expect(screen.queryByText(/Manutenção em/)).toBeNull();
  });
});
