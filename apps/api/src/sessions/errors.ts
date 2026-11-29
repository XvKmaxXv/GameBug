export class UnknownProfileError extends Error {
  constructor(readonly username: string) {
    super(`Perfil de teste desconhecido: ${username}`);
    this.name = "UnknownProfileError";
  }
}

export class InvalidSeedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidSeedError";
  }
}
