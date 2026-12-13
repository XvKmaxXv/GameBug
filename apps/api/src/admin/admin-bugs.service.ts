import { Inject, Injectable } from "@nestjs/common";
import type { AdminBug, AdminBugs, AdminChaos } from "@gamebug/shared";
import { draw } from "../bugs/engine";
import type { BugCatalog, BugDefinition } from "../bugs/catalog";
import { CHAOS_SEEDS } from "../bugs/definitions/catalog";
import { CustomPacksService } from "../bugs/custom-packs.service";
import { BUG_CATALOG, BUG_PACKS, type BugPacks } from "../bugs/tokens";
import { ENV } from "../config/env.module";
import type { Env } from "../config/env";
import { surpriseSchedule } from "../incidents/schedule";

/** Catálogo de bugs e prévia do sorteio do chaos_user (só leitura, para o dono do site). */
@Injectable()
export class AdminBugsService {
  constructor(
    @Inject(BUG_CATALOG) private readonly catalog: BugCatalog,
    @Inject(BUG_PACKS) private readonly fixedPacks: BugPacks,
    private readonly customPacks: CustomPacksService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async list(): Promise<AdminBugs> {
    const pacotes = await this.packsByBug();
    return {
      total: this.catalog.codes().length,
      sorteaveis: this.catalog.drawableCodes().length,
      itens: this.catalog.all().map((b) => view(b, pacotes)),
      seeds_conhecidas: {
        valem: this.env.CHAOS_BUG_COUNT === 5,
        chaos_bug_count: this.env.CHAOS_BUG_COUNT,
        itens: Object.entries(CHAOS_SEEDS).map(([codigo, seed]) => ({ codigo, seed })),
      },
    };
  }

  async chaos(seed: string): Promise<AdminChaos> {
    const pacotes = await this.packsByBug();
    const codigos = draw(seed, this.catalog.drawableCodes(), this.env.CHAOS_BUG_COUNT);
    return {
      seed,
      chaos_bug_count: this.env.CHAOS_BUG_COUNT,
      bugs_enabled: this.env.BUGS_ENABLED,
      bugs: codigos.map((c) => view(this.catalog.get(c)!, pacotes)),
      surpresas: surpriseSchedule(seed, "chaos", new Date(0)).map((a) => ({
        tipo: a.tipo,
        aviso_segundos: a.avisoEm ? a.avisoEm.getTime() / 1000 : null,
        inicio_segundos: a.inicio.getTime() / 1000,
        fim_segundos: a.fim.getTime() / 1000,
        atraso_ms: a.atrasoMs,
      })),
    };
  }

  /** Código → pacotes que o contêm: fixos na ordem dos pacotes, depois os próprios por nome. */
  private async packsByBug(): Promise<Map<string, string[]>> {
    const mapa = new Map<string, string[]>();
    const add = (nome: string, codigos: readonly string[]) => {
      for (const c of codigos) mapa.set(c, [...(mapa.get(c) ?? []), nome]);
    };
    for (const [nome, codigos] of Object.entries(this.fixedPacks)) add(nome, codigos);
    for (const p of await this.customPacks.list()) add(p.name, p.bugs);
    return mapa;
  }
}

function view(b: BugDefinition, pacotes: Map<string, string[]>): AdminBug {
  return {
    codigo: b.code,
    // O catálogo guarda a área como texto; o teste `bug-enums.spec.ts` garante que cabe no enum do admin.
    area: b.area as AdminBug["area"],
    tipo: b.type,
    severidade: b.severity,
    descricao: b.description,
    sintoma: b.symptom,
    frontend: b.frontend,
    escopo: b.scope,
    pacotes: pacotes.get(b.code) ?? [],
  };
}
