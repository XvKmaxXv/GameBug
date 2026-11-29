import { Global, Module } from "@nestjs/common";
import { loadEnv } from "./env";

/** Token de injeção do ambiente validado (`Env`). */
export const ENV = Symbol("ENV");

@Global()
@Module({
  providers: [{ provide: ENV, useFactory: () => loadEnv() }],
  exports: [ENV],
})
export class EnvModule {}
