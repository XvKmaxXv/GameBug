import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import {
  ADMIN_SESSOES_POR_PAGINA,
  type AdminSessionBug,
  type AdminSessionDetail,
  type AdminSessionPage,
  type AdminSessionRow,
  type AdminSessionsQuery,
  type AdminUserKind,
  addDays,
  MSG_ADMIN_SESSAO_NAO_ENCONTRADA,
} from "@gamebug/shared";
import type { Prisma, TestSession } from "@prisma/client";
import { AUTH_BUG_DOMAIN } from "../bugs/active";
import { CATALOG } from "../bugs/catalog";
import { ProblemException } from "../common/problem-details.filter";
import { REAL_NOW, type RealNow } from "../common/real-now";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { IncidentsService } from "../incidents/incidents.service";
import { PrismaService } from "../prisma/prisma.service";
import { PROFILES } from "../users/profiles";
import { reproduceText } from "./reproduce";
import { sessionStatus } from "./session-status";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Eventos mostrados no detalhe, além das áreas. */
const EVENTOS = ["sandbox_reset", "clock_advance", "clock_reset"] as const;
type EventoTipo = (typeof EVENTOS)[number];

/** Meia-noite de Brasília (`-03:00`) do dia `AAAA-MM-DD`. */
const meiaNoiteBrasilia = (dia: string) => new Date(`${dia}T00:00:00-03:00`);

/** Sessões de teste vistas pelo admin: tudo em hora real e pelas regras corretas, sem gravar nada. */
@Injectable()
export class AdminSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly incidents: IncidentsService,
    @Inject(ENV) private readonly env: Env,
    @Inject(REAL_NOW) private readonly realNow: RealNow,
  ) {}

  async list(q: AdminSessionsQuery): Promise<AdminSessionPage> {
    const startedAt: Prisma.DateTimeFilter = {};
    if (q.de) startedAt.gte = meiaNoiteBrasilia(q.de);
    if (q.ate) startedAt.lt = meiaNoiteBrasilia(addDays(q.ate, 1));
    const where: Prisma.TestSessionWhereInput = {
      ...(q.usuario !== undefined ? { username: q.usuario } : {}),
      ...(q.seed !== undefined ? { seed: q.seed } : {}),
      ...(q.de || q.ate ? { startedAt } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.testSession.count({ where }),
      this.prisma.testSession.findMany({
        where,
        orderBy: [{ startedAt: "desc" }, { id: "desc" }],
        skip: (q.pagina - 1) * ADMIN_SESSOES_POR_PAGINA,
        take: ADMIN_SESSOES_POR_PAGINA,
      }),
    ]);
    const agora = this.realNow();
    return {
      itens: rows.map((s) => this.row(s, agora)),
      pagina: q.pagina,
      por_pagina: ADMIN_SESSOES_POR_PAGINA,
      total,
    };
  }

  async detail(id: string): Promise<AdminSessionDetail> {
    const s = UUID.test(id)
      ? await this.prisma.testSession.findUnique({
          where: { id },
          include: { account: { select: { activeBugs: true } } },
        })
      : null;
    if (!s) throw new ProblemException(HttpStatus.NOT_FOUND, MSG_ADMIN_SESSAO_NAO_ENCONTRADA);

    const [areaRows, eventRows, incidentRows] = await Promise.all([
      this.prisma.sessionEvent.findMany({
        where: { sessionId: s.id, kind: "area" },
        orderBy: [{ realAt: "asc" }, { id: "asc" }],
      }),
      this.prisma.sessionEvent.findMany({
        where: { sessionId: s.id, kind: { in: [...EVENTOS] } },
        orderBy: [{ realAt: "asc" }, { id: "asc" }],
      }),
      this.prisma.sessionIncident.findMany({
        where: { sessionId: s.id },
        orderBy: [{ inicio: "asc" }, { id: "asc" }],
      }),
    ]);

    const agora = this.realNow();
    const exercitadas = new Set(areaRows.map((e) => e.area));
    const bug = (codigo: string): AdminSessionBug => {
      const def = CATALOG.get(codigo);
      return {
        codigo,
        area: def?.area ?? "",
        tipo: def?.type ?? "",
        severidade: def?.severity ?? "",
        descricao: def?.description ?? "",
        sintoma: def?.symptom ?? "",
        frontend: def?.frontend ?? false,
        area_exercitada: def !== undefined && exercitadas.has(def.area),
      };
    };
    const tipoUsuario = userKind(s);
    const bugsConta = s.account?.activeBugs ?? [];

    return {
      ...this.row(s, agora),
      tipo_usuario: tipoUsuario,
      deslocamento_segundos: s.clockOffsetSeconds,
      deslocamento_login_segundos: s.authClockOffsetSeconds,
      bugs_sessao: s.activeBugs.map(bug),
      bugs_conta: bugsConta.map(bug),
      areas: areaRows.map((e) => ({ area: e.area ?? "", primeira_vez: e.realAt.toISOString() })),
      incidentes: incidentRows.map((r) => {
        const dto = this.incidents.toDto(r, agora);
        return { tipo: dto.tipo, origem: dto.origem, inicio: dto.inicio, fim: dto.fim, status: dto.status };
      }),
      eventos: eventRows.map((e) => ({
        tipo: e.kind as EventoTipo,
        real_em: e.realAt.toISOString(),
        relogio_sessao_em: e.at.toISOString(),
        dados: (e.data ?? {}) as Record<string, unknown>,
      })),
      reproduzir: reproduceText({
        tipo_usuario: tipoUsuario,
        usuario: s.username,
        seed: s.seed,
        // Pelo domínio do e-mail (a regra do cadastro), não pelos bugs ativos: com BUGS_ENABLED=false
        // a conta @auth-bug.test continua sendo dessas.
        contaComBugs: s.username.trim().toLowerCase().endsWith(AUTH_BUG_DOMAIN),
      }),
    };
  }

  private row(s: TestSession, agora: Date): AdminSessionRow {
    return {
      id: s.id,
      usuario: s.username,
      inicio: s.startedAt.toISOString(),
      ultimo_acesso: s.lastSeenAt.toISOString(),
      seed: s.seed,
      bugs: s.activeBugs.length,
      ...sessionStatus(s, this.env, agora),
    };
  }
}

/** Conta do cadastro, usuário fixo (pelo tipo do perfil) ou próprio (mesmo que já removido). */
function userKind(s: Pick<TestSession, "accountId" | "username">): AdminUserKind {
  if (s.accountId) return "conta";
  return PROFILES[s.username]?.kind ?? "proprio";
}
