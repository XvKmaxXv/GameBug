import type { TestSession } from "@prisma/client";

declare global {
  namespace Express {
    interface Request {
      /** Sessão de teste da requisição, colocada pelo CurrentSessionGuard. */
      session?: TestSession;
      /** Posto pelo IncidentMiddleware quando o checkout segue durante o `pagamento_fora` (INC_PEDIDO_FANTASMA). */
      incidente?: { pagamentoFora: true };
      /** Sessão identificada pelo SessionIdentifier (null: nenhuma), guardada para a mesma requisição. */
      sessaoIdentificada?: TestSession | null;
      /** Login do admin, posto pelo AdminGuard (o `jti` serve ao logout). */
      admin?: { jti: string; expiraEm: Date };
    }
  }
}

export {};
