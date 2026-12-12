/**
 * `EventSource` falso para os testes (o jsdom não tem). Cada instância fica em `FakeEventSource.instances`;
 * o teste dispara a abertura, os eventos e a queda.
 */
export class FakeEventSource extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  static instances: FakeEventSource[] = [];

  readonly url: string;
  readyState = FakeEventSource.CONNECTING;

  constructor(url: string | URL) {
    super();
    this.url = String(url);
    FakeEventSource.instances.push(this);
  }

  close() {
    this.readyState = FakeEventSource.CLOSED;
  }

  /** O canal abriu (ou reabriu, numa reconexão automática do navegador). */
  emitOpen() {
    this.readyState = FakeEventSource.OPEN;
    this.dispatchEvent(new Event("open"));
  }

  emit(type: string, data: unknown, lastEventId = "") {
    this.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(data), lastEventId }));
  }

  /** O canal caiu. `fechado`: o navegador desistiu (ex.: 503 ao reconectar) e não tenta mais sozinho. */
  emitError(fechado = false) {
    this.readyState = fechado ? FakeEventSource.CLOSED : FakeEventSource.CONNECTING;
    this.dispatchEvent(new Event("error"));
  }

  /** A última instância criada que não foi fechada pela tela. */
  static ultima(): FakeEventSource | undefined {
    return FakeEventSource.instances.at(-1);
  }

  static reset() {
    FakeEventSource.instances = [];
  }
}
