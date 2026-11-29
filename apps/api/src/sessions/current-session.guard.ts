import { type CanActivate, HttpStatus, Injectable } from "@nestjs/common";
import { ProblemException } from "../common/problem-details.filter";

/**
 * Exige uma sessão de teste e a coloca em `request.session`.
 * Na Etapa 0 não existe login: sempre responde 401. A Etapa 1 troca esta implementação
 * pela leitura do token (cookie ou `Authorization: Bearer`).
 */
@Injectable()
export class CurrentSessionGuard implements CanActivate {
  canActivate(): boolean {
    throw new ProblemException(HttpStatus.UNAUTHORIZED, "Não autenticado.");
  }
}
