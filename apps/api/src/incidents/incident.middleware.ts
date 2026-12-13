// ⚠️ Os ramos INC_STATUS_500, INC_PEDIDO_FANTASMA, INC_LENTIDAO_SEM_FIM e INC_CARRINHO_PERDIDO são bugs PROPOSITAIS (gabarito do treino de QA): não remova.
import { Inject, Injectable, type NestMiddleware } from "@nestjs/common";
import { MSG_FORA_DO_AR, MSG_MANUTENCAO, MSG_PAGAMENTO_FORA, type UnavailableMotivo } from "@gamebug/shared";
import type { SessionIncident, TestSession } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { AccessTokenService } from "../auth/access-tokens";
import { accessTokenFrom, refreshTokenFrom } from "../auth/cookies";
import { RefreshTokenService } from "../auth/refresh-tokens";
import { isActive } from "../bugs/active";
import { PROBLEM_TITLES } from "../common/problem-details.filter";
import { REAL_NOW, type RealNow } from "../common/real-now";
import { SLEEP, type Sleep } from "../common/sleep";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { PrismaService } from "../prisma/prisma.service";
import { SessionsService } from "../sessions/sessions.service";
import { IncidentsService } from "./incidents.service";

/** Prefixos que nenhum incidente afeta. */
const ISENTOS = ["/api/test", "/api/health", "/api/docs", "/api/redoc"];
/** O documento OpenAPI, isento só nos caminhos exatos. */
const OPENAPI = ["/api/openapi.json", "/api/openapi.yaml"];

/** As 7 rotas de pagamento do `pagamento_fora` (método + caminho, qualquer que seja o corpo). */
const PAGAMENTO: readonly (readonly [method: string, path: RegExp])[] = [
  ["POST", /^\/api\/checkout$/],
  ["POST", /^\/api\/orders\/[^/]+\/pix\/confirm$/],
  ["POST", /^\/api\/subscription$/],
  ["PATCH", /^\/api\/subscription$/],
  ["PUT", /^\/api\/subscription\/card$/],
  ["POST", /^\/api\/subscription\/retry$/],
  ["POST", /^\/api\/rentals\/[^/]+\/renew$/],
];

const MUTAVEIS = ["POST", "PUT", "PATCH", "DELETE"];

/** Quanto a lentidão do INC_LENTIDAO_SEM_FIM continua depois do fim. */
const LENTIDAO_EXTRA_MS = 60_000;

const MENSAGENS: Readonly<Record<UnavailableMotivo, string>> = {
  fora_do_ar: MSG_FORA_DO_AR,
  manutencao: MSG_MANUTENCAO,
  pagamento_fora: MSG_PAGAMENTO_FORA,
};

/** Caminho sem a query e sem a barra final, em minúsculas: o roteador do Express não diferencia maiúsculas. */
function caminho(req: Request): string {
  const path = (req.originalUrl.split("?")[0] ?? "").toLowerCase();
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

function isento(method: string, path: string): boolean {
  if (method === "POST" && path === "/api/auth/login") return true;
  // Prefixo só no limite do segmento: `/api/health` e `/api/health/...`, mas não `/api/healthy`.
  return OPENAPI.includes(path) || ISENTOS.some((p) => path === p || path.startsWith(`${p}/`));
}

/** Segundos que faltam para o fim, arredondados para cima, no mínimo 1. */
export function retryAfter(fim: Date, agora: Date): number {
  return Math.max(1, Math.ceil((fim.getTime() - agora.getTime()) / 1000));
}

/** Problem Details escrito direto: o middleware roda fora dos filtros de exceção do Nest. */
function problem(res: Response, status: number, detail: string, extra: Record<string, unknown> = {}): void {
  const body = { type: "about:blank", title: PROBLEM_TITLES[status], status, detail, ...extra };
  res.status(status).type("application/problem+json").send(JSON.stringify(body));
}

/**
 * Efeitos dos incidentes, antes de todas as rotas. Identifica a sessão pelo token (só lendo, sem marcar
 * atividade) e aplica o efeito do incidente em andamento: 503, atraso ou queda da conexão.
 * Sem sessão identificável, ou com a sessão revogada, passa direto.
 */
@Injectable()
export class IncidentMiddleware implements NestMiddleware {
  constructor(
    private readonly incidents: IncidentsService,
    private readonly accessTokens: AccessTokenService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly sessions: SessionsService,
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
    @Inject(SLEEP) private readonly sleep: Sleep,
    @Inject(REAL_NOW) private readonly realNow: RealNow,
  ) {}

  async use(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await this.apply(req, res, next);
    } catch (e) {
      next(e);
    }
  }

  private async apply(req: Request, res: Response, next: NextFunction): Promise<void> {
    const path = caminho(req);
    // 1. Rota isenta.
    if (isento(req.method, path)) return next();
    const session = await this.identify(req, path);
    if (!session) return next();

    const agora = this.realNow();
    const atual = await this.incidents.current(session.id, agora);
    const andamento = atual && this.incidents.status(atual, agora) === "em_andamento" ? atual : null;

    // 2. Site fora do ar ou em manutenção.
    if (andamento && (andamento.tipo === "fora_do_ar" || andamento.tipo === "manutencao")) {
      // ⚠️ Bug proposital (INC_STATUS_500): no fora_do_ar, as ações que alteram dados (POST, PUT, PATCH, DELETE)
      // respondem 500 "Erro interno.", sem Retry-After e sem motivo. As leituras (GET) seguem com o 503 certo.
      if (
        andamento.tipo === "fora_do_ar" &&
        MUTAVEIS.includes(req.method) &&
        isActive(session, "INC_STATUS_500", this.env)
      ) {
        return problem(res, 500, "Erro interno.");
      }
      return this.unavailable(res, andamento.tipo, andamento.fim, agora);
    }

    // 6. Primeira requisição depois de um fora_do_ar ou manutenção encerrado.
    await this.afterOutage(session, agora);

    // 3. Pagamento fora: só as rotas de pagamento.
    if (
      andamento?.tipo === "pagamento_fora" &&
      PAGAMENTO.some(([m, p]) => m === req.method && p.test(path))
    ) {
      // ⚠️ Bug proposital (INC_PEDIDO_FANTASMA): o checkout segue até o controller, que grava um pedido
      // recusado com os itens do carrinho e responde o mesmo 503.
      if (path === "/api/checkout" && isActive(session, "INC_PEDIDO_FANTASMA", this.env)) {
        res.setHeader("Retry-After", String(retryAfter(andamento.fim, agora)));
        req.incidente = { pagamentoFora: true };
        return next();
      }
      return this.unavailable(res, "pagamento_fora", andamento.fim, agora);
    }

    // 4. Lentidão.
    const atraso = await this.delay(session, andamento, agora);
    if (atraso > 0) await this.sleep(atraso);

    // 5. Queda da conexão: a próxima ação que altera dados é processada, mas a resposta não sai.
    // As rotas de autenticação não sofrem a queda nem a consomem: cortar a renovação gravaria o token novo
    // sem entregar o cookie, e a nova tentativa seria tratada como reuso (sessão revogada).
    if (
      andamento?.tipo === "queda_conexao" &&
      MUTAVEIS.includes(req.method) &&
      !path.startsWith("/api/auth/")
    ) {
      const chave = req.headers["idempotency-key"];
      const { count } = await this.prisma.sessionIncident.updateMany({
        where: { id: andamento.id, encerradoEm: null },
        data: {
          encerradoEm: agora,
          fim: agora,
          chaveCortada: typeof chave === "string" ? chave : null,
        },
      });
      if (count === 1) this.cut(req, res);
    }
    return next();
  }

  /** Sessão pelo token de acesso (assinatura válida, mesmo vencido) ou, na renovação, pelo cookie de renovação. */
  private async identify(req: Request, path: string): Promise<TestSession | null> {
    const token = accessTokenFrom(req);
    const claims = token ? await this.accessTokens.verify(token) : null;
    if (claims) {
      const session = await this.sessions.findAlive(claims.sid);
      if (session && session.username === claims.sub) return session;
    }
    if (path === "/api/auth/refresh") {
      const raw = refreshTokenFrom(req);
      const sessionId = raw ? await this.refreshTokens.sessionIdOf(raw) : null;
      if (sessionId) return this.sessions.findAlive(sessionId);
    }
    return null;
  }

  private unavailable(res: Response, motivo: UnavailableMotivo, fim: Date, agora: Date): void {
    res.setHeader("Retry-After", String(retryAfter(fim, agora)));
    problem(res, 503, MENSAGENS[motivo], { motivo });
  }

  /** Atraso desta requisição: o da lentidão em andamento. */
  private async delay(session: TestSession, andamento: SessionIncident | null, agora: Date): Promise<number> {
    if (andamento?.tipo === "lentidao") return andamento.atrasoMs ?? 0;
    // ⚠️ Bug proposital (INC_LENTIDAO_SEM_FIM): a lentidão continua por mais 60 s depois do fim.
    if (!isActive(session, "INC_LENTIDAO_SEM_FIM", this.env)) return 0;
    const recente = await this.prisma.sessionIncident.findFirst({
      where: {
        sessionId: session.id,
        tipo: "lentidao",
        inicio: { lte: agora },
        fim: { lte: agora, gt: new Date(agora.getTime() - LENTIDAO_EXTRA_MS) },
      },
      orderBy: { fim: "desc" },
    });
    return recente?.atrasoMs ?? 0;
  }

  /**
   * Marca, uma vez só, os fora_do_ar e manutenções já encerrados (quem grava `posQuedaAplicado` ganha).
   * Sem bug, é só a marca.
   */
  private async afterOutage(session: TestSession, agora: Date): Promise<void> {
    const encerrados = await this.prisma.sessionIncident.findMany({
      where: {
        sessionId: session.id,
        tipo: { in: ["fora_do_ar", "manutencao"] },
        posQuedaAplicado: false,
        OR: [{ encerradoEm: { not: null } }, { fim: { lte: agora } }],
      },
      select: { id: true, inicio: true, fim: true },
    });
    for (const row of encerrados) {
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.sessionIncident.updateMany({
          where: { id: row.id, posQuedaAplicado: false },
          data: { posQuedaAplicado: true },
        });
        // A manutenção encerrada ainda no aviso não chegou a derrubar o site.
        const aconteceu = row.inicio < row.fim;
        // ⚠️ Bug proposital (INC_CARRINHO_PERDIDO): depois da queda, o carrinho da sessão é esvaziado (cupom incluso).
        if (count === 1 && aconteceu && isActive(session, "INC_CARRINHO_PERDIDO", this.env)) {
          await tx.cartItem.deleteMany({ where: { sessionId: session.id } });
          await tx.testSession.updateMany({ where: { id: session.id }, data: { cartCoupon: null } });
        }
      });
    }
  }

  /** A rota roda normalmente, mas nada é escrito: no fim, o socket é destruído sem resposta. */
  private cut(req: Request, res: Response): void {
    res.writeHead = () => res;
    res.write = () => true;
    res.end = () => {
      req.socket.destroy();
      return res;
    };
  }
}
