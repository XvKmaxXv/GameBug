import { Injectable } from "@nestjs/common";
import type { TestSession } from "@prisma/client";
import { SessionsService } from "../sessions/sessions.service";

/** Volta os dados de uma área (carrinho, biblioteca...) ao estado inicial da sessão. */
export type ResetHandler = (session: TestSession) => Promise<void>;

/**
 * Caixa de areia: cada área do produto registra aqui como voltar os seus dados
 * ao estado inicial da sessão. O reset chama os handlers na ordem de registro.
 */
@Injectable()
export class SandboxRegistry {
  private readonly handlers = new Map<string, ResetHandler>();

  constructor(private readonly sessions: SessionsService) {}

  register(name: string, fn: ResetHandler): void {
    if (this.handlers.has(name)) throw new Error(`Handler de reset já registrado: ${name}`);
    this.handlers.set(name, fn);
  }

  async reset(session: TestSession): Promise<string[]> {
    const names = [...this.handlers.keys()];
    for (const name of names) await this.handlers.get(name)!(session);
    await this.sessions.recordEvent(session, "sandbox_reset", undefined, { handlers: names });
    return names;
  }
}
