import { Global, Module } from "@nestjs/common";
import { AccessTokenService } from "./access-tokens";
import { RefreshTokenService } from "./refresh-tokens";

/** Global: o CurrentSessionGuard é usado nos controllers de vários módulos. */
@Global()
@Module({
  providers: [AccessTokenService, RefreshTokenService],
  exports: [AccessTokenService, RefreshTokenService],
})
export class TokensModule {}
