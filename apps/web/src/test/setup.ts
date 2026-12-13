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

// O jsdom não tem matchMedia. Padrão estável (nada casa): os testes que precisam de uma largura o trocam com
// `vi.stubGlobal`, e o `vi.unstubAllGlobals()` volta a este, nunca a "não existe". Sem isto, uma renderização
// assíncrona depois do `afterEach` do teste (que desfaz o stub antes do `cleanup`) quebrava com
// "window.matchMedia is not a function".
if (typeof window !== "undefined" && typeof window.matchMedia !== "function") {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}
