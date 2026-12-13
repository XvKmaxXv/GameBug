import { SetMetadata } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";

/** Nomes dos dois limites por IP: o geral (toda a API) e o de login (as rotas com `@LimiteLogin()`). */
export const LIMITE_GERAL = "geral";
export const LIMITE_LOGIN = "login";

/** Metadata que marca uma rota como de login, cadastro ou recuperação de senha. */
export const LIMITE_LOGIN_METADATA = "gamebug:limite-login";

/** A rota conta também no limite `login` (além do geral). */
export const LimiteLogin = () => SetMetadata(LIMITE_LOGIN_METADATA, true);

/** A rota (ou o controller) fica fora dos dois limites: health e painel admin. */
export const SemLimite = () => SkipThrottle({ [LIMITE_GERAL]: true, [LIMITE_LOGIN]: true });
