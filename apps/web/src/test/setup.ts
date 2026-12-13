import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { FakeEventSource } from "./event-source";

afterEach(() => cleanup());

// O jsdom não tem ResizeObserver; o Radix Slider usa para medir o controle.
if (!("ResizeObserver" in globalThis)) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// O jsdom não tem EventSource; o canal de notificações usa. Os testes controlam a instância falsa.
globalThis.EventSource = FakeEventSource as unknown as typeof EventSource;
afterEach(() => FakeEventSource.reset());

// O jsdom não tem estas APIs de ponteiro/rolagem; o Radix Dropdown usa ao abrir e navegar.
if (typeof Element !== "undefined") {
  const proto = Element.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture ??= () => false;
  proto.setPointerCapture ??= () => {};
  proto.releasePointerCapture ??= () => {};
  proto.scrollIntoView ??= () => {};
}
