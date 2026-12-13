import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import {
  MSG_ADMIN_PACOTE_FIXO,
  MSG_ADMIN_PACOTE_NAO_ENCONTRADO,
  MSG_ADMIN_PACOTE_REPETIDO,
  msgAdminBugInvalido,
  msgAdminBugRepetido,
  msgAdminPacoteEmUso,
} from "@gamebug/shared";
import { Prisma, type CustomPack } from "@prisma/client";
import { ProblemException } from "../common/problem-details.filter";
import { PrismaService } from "../prisma/prisma.service";
import { BUG_CATALOG, BUG_PACKS, type BugPacks } from "./tokens";
import { BugCatalog } from "./catalog";

/**
 * Pacotes de bugs próprios, criados no admin (sem bugs: é a referência do dono do site). Os bugs ficam
 * gravados ordenados; uma mudança vale no próximo login dos usuários do pacote (as sessões abertas guardam
 * o gabarito com que nasceram).
 */
@Injectable()
export class CustomPacksService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(BUG_CATALOG) private readonly catalog: BugCatalog,
    @Inject(BUG_PACKS) private readonly packs: BugPacks,
  ) {}

  /** Nome de um pacote fixo (Object.hasOwn: "constructor" e afins não contam). */
  isFixed(nome: string): boolean {
    return Object.hasOwn(this.packs, nome);
  }

  list(): Promise<CustomPack[]> {
    return this.prisma.customPack.findMany({ orderBy: { name: "asc" } });
  }

  async create(nome: string, bugs: readonly string[]): Promise<CustomPack> {
    const ordenados = this.validBugs(bugs);
    if (this.isFixed(nome)) throw new ProblemException(HttpStatus.CONFLICT, MSG_ADMIN_PACOTE_REPETIDO);
    try {
      return await this.prisma.customPack.create({ data: { name: nome, bugs: ordenados } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
        throw new ProblemException(HttpStatus.CONFLICT, MSG_ADMIN_PACOTE_REPETIDO);
      throw e;
    }
  }

  async update(nome: string, bugs: readonly string[]): Promise<CustomPack> {
    const ordenados = this.validBugs(bugs);
    if (this.isFixed(nome)) throw new ProblemException(HttpStatus.FORBIDDEN, MSG_ADMIN_PACOTE_FIXO);
    try {
      return await this.prisma.customPack.update({ where: { name: nome }, data: { bugs: ordenados } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") throw naoEncontrado();
      throw e;
    }
  }

  /**
   * Apaga o pacote, se nenhum usuário próprio o usa. A linha do pacote fica travada até o fim, e a criação de
   * usuário trava a mesma linha (`FOR SHARE`): um usuário criado ao mesmo tempo nunca fica com pacote apagado.
   */
  async remove(nome: string): Promise<void> {
    if (this.isFixed(nome)) throw new ProblemException(HttpStatus.FORBIDDEN, MSG_ADMIN_PACOTE_FIXO);
    await this.prisma.$transaction(async (tx) => {
      const linha = await tx.$queryRaw<{ name: string }[]>`
        SELECT name FROM custom_packs WHERE name = ${nome} FOR UPDATE`;
      if (linha.length === 0) throw naoEncontrado();
      const usuario = await tx.customUser.findFirst({
        where: { pack: nome },
        orderBy: { username: "asc" },
        select: { username: true },
      });
      if (usuario) throw new ProblemException(HttpStatus.CONFLICT, msgAdminPacoteEmUso(usuario.username));
      await tx.customPack.delete({ where: { name: nome } });
    });
  }

  /** Bugs atuais do pacote: fixo → os do pacote fixo (ordenados); próprio → os gravados; senão null. */
  async bugsOf(nome: string): Promise<string[] | null> {
    if (this.isFixed(nome)) return [...this.packs[nome as keyof BugPacks]].sort();
    const pack = await this.prisma.customPack.findUnique({ where: { name: nome } });
    return pack ? pack.bugs : null;
  }

  /**
   * Confere os bugs na ordem da lista e recusa (422) o primeiro inválido: repetido, inexistente ou fora do
   * escopo sessão (só os sorteáveis). Devolve a lista ordenada.
   */
  private validBugs(bugs: readonly string[]): string[] {
    const sorteaveis = new Set(this.catalog.drawableCodes());
    const vistos = new Set<string>();
    for (const code of bugs) {
      const detail = vistos.has(code)
        ? msgAdminBugRepetido(code)
        : sorteaveis.has(code)
          ? null
          : msgAdminBugInvalido(code);
      if (detail)
        throw new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, detail, [
          { campo: "bugs", mensagem: detail },
        ]);
      vistos.add(code);
    }
    return [...bugs].sort();
  }
}

const naoEncontrado = () => new ProblemException(HttpStatus.NOT_FOUND, MSG_ADMIN_PACOTE_NAO_ENCONTRADO);
