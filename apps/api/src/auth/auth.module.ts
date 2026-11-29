import { Module } from "@nestjs/common";
import { AccessTokenService } from "./access-tokens";
import { RefreshTokenService } from "./refresh-tokens";

@Module({
  providers: [AccessTokenService, RefreshTokenService],
  exports: [AccessTokenService, RefreshTokenService],
})
export class AuthModule {}
