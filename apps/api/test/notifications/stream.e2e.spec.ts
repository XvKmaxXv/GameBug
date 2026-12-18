import { randomUUID } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { INestApplication } from "@nestjs/common";
import type { AppNotification } from "@gamebug/shared";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { REALTIME_TIMINGS, RealtimeHub } from "../../src/notifications/realtime-hub";
import { PrismaService } from "../../src/prisma/prisma.service";
import { createTestApp } from "../helpers/create-test-app";
import { truncateAll } from "../helpers/db";
import { login, type LoggedIn } from "../helpers/login";
import { CARTAO } from "../subscription/helpers";

type Server = Parameters<typeof request>[0];

interface Evento {
  id: string | null;
  event: string;
  data: Record<string, unknown>;
}

/** Leitor de um canal SSE aberto com fetch: junta os eventos e os pings que chegam. */
class Canal {
  readonly eventos: Evento[] = [];
  pings = 0;
  fechado = false;
  private readonly abort = new AbortController();
  private resto = "";
  response!: Response;

  static async abrir(url: string, headers: Record<string, string>): Promise<Canal> {
    const c = new Canal();
    c.response = await fetch(url, { headers, signal: c.abort.signal });
    if (c.response.ok && c.response.body) void c.ler(c.response.body.getReader());
    else c.fechado = true;
    return c;
  }

  private async ler(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<void> {
    const decoder = new TextDecoder();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        this.resto += decoder.decode(value, { stream: true });
        let fim: number;
        while ((fim = this.resto.indexOf("\n\n")) >= 0) {
          this.bloco(this.resto.slice(0, fim));
          this.resto = this.resto.slice(fim + 2);
        }
      }
    } catch {
      // Abortado pelo teste.
    } finally {
      this.fechado = true;
    }
  }

  private bloco(texto: string): void {
    if (texto === ": ping") {
      this.pings += 1;
      return;
    }
    let id: string | null = null;
    let event = "message";
    let data = "";
    for (const linha of texto.split("\n")) {
      if (linha.startsWith("id: ")) id = linha.slice(4);
      else if (linha.startsWith("event: ")) event = linha.slice(7);
      else if (linha.startsWith("data: ")) data += linha.slice(6);
    }
    this.eventos.push({ id, event, data: JSON.parse(data) as Record<string, unknown> });
  }

  /** Espera até a condição valer (ou falha depois de `ms`). */
  async ate(cond: () => boolean, ms = 2000, oQue = "condição"): Promise<void> {
    const limite = Date.now() + ms;
    while (!cond()) {
      if (Date.now() > limite)
        throw new Error(`Tempo esgotado esperando ${oQue}: ${JSON.stringify(this.eventos)}`);
      await new Promise((r) => setTimeout(r, 20));
    }
  }

  notificacoes(tipo?: string): Evento[] {
    return this.eventos.filter((e) => e.event === "notificacao" && (!tipo || e.data["tipo"] === tipo));
  }

  fechar(): void {
    this.abort.abort();
    this.fechado = true;
  }
}

describe("canal de notificações em tempo real", () => {
  let app: INestApplication;
  let server: Server;
  let prisma: PrismaService;
  let base: string;
  const canais: Canal[] = [];

  beforeAll(async () => {
    app = await createTestApp({
      configure: (b) => b.overrideProvider(REALTIME_TIMINGS).useValue({ tickMs: 50, pingMs: 100 }),
    });
    await app.listen(0, "127.0.0.1");
    server = app.getHttpServer();
    base = `http://127.0.0.1:${((server as HttpServer).address() as AddressInfo).port}`;
    prisma = app.get(PrismaService);
  });
  afterAll(async () => app.close());

  let s: LoggedIn;
  beforeEach(async () => {
    await truncateAll(prisma);
    s = await login(server, "qa_user");
  });
  afterEach(() => {
    for (const c of canais.splice(0)) c.fechar();
  });

  const auth = (r: request.Test) => r.set("Authorization", `Bearer ${s.accessToken}`);

  /**
   * Barreira: publica no canal uma notificação marcadora com a sequência `seq` e espera ela chegar. O canal
   * é ordenado, então o que tivesse de chegar antes (uma repetida, por exemplo) já chegou.
   */
  async function marco(c: Canal, seq: number): Promise<void> {
    const dados = { ...c.notificacoes()[0]!.data, id: `marco-${seq}` } as unknown as AppNotification;
    app.get(RealtimeHub).publish(s.sessionId, { tipo: "notificacao", seq, dados });
    await c.ate(() => c.eventos.some((e) => e.id === String(seq)), 2000, `o marco ${seq}`);
  }

  async function abrir(headers: Record<string, string> = {}, query = ""): Promise<Canal> {
    const c = await Canal.abrir(`${base}/api/notifications/stream${query}`, {
      Cookie: s.cookies.join("; "),
      ...headers,
    });
    canais.push(c);
    return c;
  }

  /** Compra o jogo com cartão aprovado (gera `pedido_confirmado`). */
  async function comprar(jogo_id: number): Promise<void> {
    expect((await auth(request(server).post("/api/cart/items")).send({ jogo_id })).status).toBe(201);
    const total = (await auth(request(server).get("/api/cart"))).body.total as number;
    const r = await auth(request(server).post("/api/checkout"))
      .set("Idempotency-Key", randomUUID())
      .send({
        comprador: { nome: "Ana Teste", cpf: "529.982.247-25", email: "ana@exemplo.test" },
        pagamento: { tipo: "cartao", ...CARTAO, parcelas: 1 },
        total_esperado: total,
      });
    expect(r.status, r.text).toBe(201);
  }

  async function notificacoesGravadas(): Promise<number> {
    return prisma.sessionNotification.count({ where: { sessionId: s.sessionId } });
  }

  it("ao vivo: pagar um pedido manda o pedido_confirmado pelo canal aberto, com os cabeçalhos e o ping", async () => {
    const c = await abrir();
    expect(c.response.status).toBe(200);
    expect(c.response.headers.get("content-type")).toBe("text/event-stream; charset=utf-8");
    expect(c.response.headers.get("cache-control")).toBe("no-cache, no-transform");
    expect(c.response.headers.get("x-accel-buffering")).toBe("no");

    await comprar(3);
    await c.ate(() => c.notificacoes("pedido_confirmado").length === 1, 2000, "pedido_confirmado");
    const [evento] = c.notificacoes("pedido_confirmado");
    expect(evento!.id).toBe("1");
    expect(evento!.data).toMatchObject({ tipo: "pedido_confirmado", lida: false });
    expect(evento!.data).not.toHaveProperty("seq");
    await c.ate(() => c.pings > 0, 1000, "ping");
  });

  it("Foco 4: reconectar com Last-Event-ID reenvia só as notificações depois dele, em ordem", async () => {
    const c1 = await abrir();
    await comprar(3);
    await c1.ate(() => c1.notificacoes().length === 1, 2000, "a notificação de seq 1");
    expect(c1.notificacoes()[0]!.id).toBe("1");
    c1.fechar();

    await comprar(11);
    await comprar(5);
    const limite = Date.now() + 2000;
    while ((await notificacoesGravadas()) < 3 && Date.now() < limite)
      await new Promise((r) => setTimeout(r, 20));
    expect(await notificacoesGravadas()).toBe(3);

    const c2 = await abrir({ "Last-Event-ID": "1" });
    await c2.ate(() => c2.notificacoes().length >= 2, 2000, "as notificações 2 e 3");
    await marco(c2, 4);
    expect(c2.notificacoes().map((e) => e.id)).toEqual(["2", "3", "4"]);

    // A alternativa por query faz o mesmo.
    const c3 = await abrir({}, "?ultimo=2");
    await c3.ate(() => c3.notificacoes().length >= 1, 2000, "a notificação 3");
    expect(c3.notificacoes().map((e) => e.id)).toEqual(["3"]);
  });

  it("publicação atrasada depois do reenvio não repete a notificação", async () => {
    await comprar(3);
    await comprar(11);
    const limite = Date.now() + 2000;
    while ((await notificacoesGravadas()) < 2 && Date.now() < limite)
      await new Promise((r) => setTimeout(r, 20));

    const c = await abrir({ "Last-Event-ID": "1" });
    await c.ate(() => c.notificacoes().length === 1, 2000, "o reenvio da 2");
    const [reenviada] = c.notificacoes();
    expect(reenviada!.id).toBe("2");

    // A publicação da 2 chega atrasada, depois do reenvio; a 1 o cliente já tinha (Last-Event-ID).
    const hub = app.get(RealtimeHub);
    const dados = reenviada!.data as unknown as AppNotification;
    hub.publish(s.sessionId, { tipo: "notificacao", seq: 2, dados });
    const primeira = await prisma.sessionNotification.findFirstOrThrow({ where: { seq: 1 } });
    hub.publish(s.sessionId, { tipo: "notificacao", seq: 1, dados: { ...dados, id: primeira.id } });
    await marco(c, 3);
    expect(c.notificacoes().map((e) => e.id)).toEqual(["2", "3"]);
  });

  it("reset com o canal aberto: a sequência continua, a nova chega uma vez e a reconexão antiga a recebe", async () => {
    const c = await abrir();
    await comprar(3);
    await c.ate(() => c.notificacoes().length === 1, 2000, "a primeira notificação");
    expect((await auth(request(server).post("/api/test/reset"))).status).toBe(200);
    await comprar(3);
    await c.ate(() => c.notificacoes().length === 2, 2000, "a notificação depois do reset");
    await marco(c, 3);
    expect(c.notificacoes().map((e) => e.id)).toEqual(["1", "2", "3"]);

    // Reconectar com o Last-Event-ID de antes do reset recebe a de depois.
    const c2 = await abrir({ "Last-Event-ID": "1" });
    await c2.ate(() => c2.notificacoes().length === 1, 2000, "a notificação depois do reset");
    expect(c2.notificacoes()[0]!.id).toBe("2");
    expect(c2.notificacoes()[0]!.data["id"]).toBe(c.notificacoes()[1]!.data["id"]);
  });

  it("manutenção: aviso, notificação e começo chegam em ordem e o canal fecha; reaberto, chega a conclusão", async () => {
    const c = await abrir();
    const r = await auth(request(server).post("/api/test/incident")).send({
      tipo: "manutencao",
      aviso_segundos: 1,
      segundos: 1,
    });
    expect(r.status, r.text).toBe(201);
    await c.ate(() => c.fechado, 3000, "o canal fechar");
    const resumo = c.eventos.map((e) =>
      e.event === "incidente" ? `incidente:${String(e.data["status"])}` : String(e.data["tipo"]),
    );
    expect(resumo).toEqual(["incidente:avisado", "manutencao_programada", "incidente:em_andamento"]);
    const andamento = c.eventos[2]!.data;
    expect(Object.keys(andamento).sort()).toEqual(["aviso_em", "fim", "inicio", "status", "tipo"]);
    expect(andamento["tipo"]).toBe("manutencao");

    // Durante a manutenção, o canal recusa a reconexão.
    expect((await abrir()).response.status).toBe(503);

    const fim = new Date(andamento["fim"] as string).getTime();
    await new Promise((r) => setTimeout(r, Math.max(0, fim - Date.now()) + 50));
    const c2 = await abrir({ "Last-Event-ID": "1" });
    expect(c2.response.status).toBe(200);
    await c2.ate(() => c2.notificacoes("manutencao_concluida").length === 1, 2000, "manutencao_concluida");
    await c2.ate(() => c2.eventos.some((e) => e.event === "incidente"), 1000, "o fim do incidente");
    expect(c2.eventos.find((e) => e.event === "incidente")!.data).toMatchObject({
      tipo: "manutencao",
      status: "encerrado",
    });
  });

  it("logout: o canal fecha no tick seguinte", async () => {
    const c = await abrir();
    expect(c.response.status).toBe(200);
    expect((await auth(request(server).post("/api/auth/logout"))).status).toBe(204);
    await c.ate(() => c.fechado, 500, "o canal fechar");
  });

  it("sem login → 401; com o site fora do ar → 503", async () => {
    const semLogin = await Canal.abrir(`${base}/api/notifications/stream`, {});
    canais.push(semLogin);
    expect(semLogin.response.status).toBe(401);

    const r = await auth(request(server).post("/api/test/incident")).send({
      tipo: "fora_do_ar",
      segundos: 30,
    });
    expect(r.status, r.text).toBe(201);
    const fora = await abrir();
    expect(fora.response.status).toBe(503);
    expect(fora.response.headers.get("retry-after")).toBeTruthy();
    expect(await fora.response.json()).toMatchObject({ status: 503, motivo: "fora_do_ar" });
  });

  it("canal aberto quando o site sai do ar: manda o incidente em andamento e fecha", async () => {
    const c = await abrir();
    expect(
      (await auth(request(server).post("/api/test/incident")).send({ tipo: "fora_do_ar", segundos: 30 }))
        .status,
    ).toBe(201);
    await c.ate(() => c.fechado, 1000, "o canal fechar");
    expect(c.eventos.map((e) => [e.event, e.data["tipo"], e.data["status"]])).toEqual([
      ["incidente", "fora_do_ar", "em_andamento"],
    ]);
  });
});
