import { HttpStatus } from "@nestjs/common";
import { ProblemException } from "../common/problem-details.filter";

export class UnknownProfileError extends Error {
  constructor(readonly username: string) {
    super(`Perfil de teste desconhecido: ${username}`);
    this.name = "UnknownProfileError";
  }
}

/** Seed fora de `^[A-Za-z0-9_-]{1,32}$`: em qualquer rota, vira 422 com o campo `seed`. */
export class InvalidSeedError extends ProblemException {
  constructor(message: string) {
    super(HttpStatus.UNPROCESSABLE_ENTITY, message, [{ campo: "seed", mensagem: message }]);
    this.name = "InvalidSeedError";
  }
}
