import type { TestSession } from "@prisma/client";

declare global {
  namespace Express {
    interface Request {
      /** Sessão de teste da requisição, colocada pelo CurrentSessionGuard. */
      session?: TestSession;
    }
  }
}

export {};
