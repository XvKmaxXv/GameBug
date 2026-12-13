import { HttpStatus, Injectable } from "@nestjs/common";
import {
  MSG_ADMIN_USUARIO_FIXO,
  MSG_ADMIN_USUARIO_NAO_ENCONTRADO,
  MSG_ADMIN_USUARIO_REPETIDO,
  msgAdminPacoteDoUsuario,
} from "@gamebug/shared";
import { Prisma, type CustomUser } from "@prisma/client";
import { CustomPacksService } from "../bugs/custom-packs.service";
import { ProblemException } from "../common/problem-details.filter";
import { PrismaService } from "../prisma/prisma.service";
import { SessionsService } from "../sessions/sessions.service";
import { PROFILES } from "./profiles";

/** Nome reservado: o login do admin. */
const ADMIN = "admin";

/**
 * Usuários de teste próprios, criados no admin. Entram com a senha comum dos usuários de teste e recebem os
 * bugs atuais do pacote (fixo ou próprio) a cada login. Não aparecem na lista de usuários do site.
 */
@Injectable()
export class CustomUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly packs: CustomPacksService,
    private readonly sessions: SessionsService,
  ) {}

  list(): Promise<CustomUser[]> {
    return this.prisma.customUser.findMany({ orderBy: { username: "asc" } });
  }

  /**
   * Cria o usuário. 422 se o pacote não existe; 409 se o nome é de um usuário fixo, do admin ou de outro
   * próprio. Com pacote próprio, a linha do pacote fica travada (`FOR SHARE`) até gravar o usuário: a
   * exclusão do pacote ao mesmo tempo espera e então vê o usuário.
   */
  async create(usuario: string, pacote: string): Promise<CustomUser> {
    const pacoteInexistente = () => {
      const detail = msgAdminPacoteDoUsuario(pacote);
      return new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, detail, [
        { campo: "pacote", mensagem: detail },
      ]);
    };
    const fixo = this.packs.isFixed(pacote);
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (!fixo) {
          const linha = await tx.$queryRaw<{ name: string }[]>`
            SELECT name FROM custom_packs WHERE name = ${pacote} FOR SHARE`;
          if (linha.length === 0) throw pacoteInexistente();
        }
        if (Object.hasOwn(PROFILES, usuario) || usuario === ADMIN)
          throw new ProblemException(HttpStatus.CONFLICT, MSG_ADMIN_USUARIO_REPETIDO);
        return tx.customUser.create({ data: { username: usuario, pack: pacote } });
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
        throw new ProblemException(HttpStatus.CONFLICT, MSG_ADMIN_USUARIO_REPETIDO);
      throw e;
    }
  }

  /**
   * Apaga o usuário e encerra as sessões abertas com o nome dele (motivo `usuario_removido`, que também apaga
   * os tokens de renovação). As sessões continuam no banco: o histórico é por nome.
   */
  async remove(usuario: string): Promise<void> {
    if (Object.hasOwn(PROFILES, usuario))
      throw new ProblemException(HttpStatus.FORBIDDEN, MSG_ADMIN_USUARIO_FIXO);
    // Apaga antes de revogar: um login que chegue depois já não acha o usuário.
    const { count } = await this.prisma.customUser.deleteMany({ where: { username: usuario } });
    if (count === 0) throw new ProblemException(HttpStatus.NOT_FOUND, MSG_ADMIN_USUARIO_NAO_ENCONTRADO);
    const abertas = await this.prisma.testSession.findMany({
      where: { username: usuario, accountId: null, revokedAt: null },
      select: { id: true },
    });
    for (const { id } of abertas) await this.sessions.revoke(id, "usuario_removido");
  }

  /** Bugs do login de um usuário próprio: null se ele não existe; senão os bugs atuais do pacote dele. */
  async loginBugs(usuario: string): Promise<string[] | null> {
    const user = await this.prisma.customUser.findUnique({ where: { username: usuario } });
    if (!user) return null;
    // O pacote não some enquanto houver usuário nele (a exclusão recusa); sem ele, entra sem bugs.
    return (await this.packs.bugsOf(user.pack)) ?? [];
  }
}
