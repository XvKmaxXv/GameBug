// ⚠️ Os desvios deste módulo são PROPOSITAIS (gabarito do treino de QA): não corrija, não remova, não "limpe".
import { Global, Inject, Module, type OnModuleInit } from "@nestjs/common";
import { BugCatalog, CATALOG } from "./catalog";
import { PACKS, type PackName, validatePacks } from "./packs";

/** Tokens de injeção do catálogo e dos pacotes (os testes podem substituí-los). */
export const BUG_CATALOG = Symbol("BUG_CATALOG");
export const BUG_PACKS = Symbol("BUG_PACKS");

export type BugPacks = Readonly<Record<PackName, readonly string[]>>;

@Global()
@Module({
  providers: [
    { provide: BUG_CATALOG, useValue: CATALOG },
    { provide: BUG_PACKS, useValue: PACKS },
  ],
  exports: [BUG_CATALOG, BUG_PACKS],
})
export class BugsModule implements OnModuleInit {
  constructor(
    @Inject(BUG_CATALOG) private readonly catalog: BugCatalog,
    @Inject(BUG_PACKS) private readonly packs: BugPacks,
  ) {}

  /** A API não sobe com um pacote que cita bug inexistente. */
  onModuleInit(): void {
    validatePacks(this.catalog, this.packs);
  }
}
