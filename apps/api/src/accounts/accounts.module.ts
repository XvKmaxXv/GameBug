import { Module } from "@nestjs/common";
import { InboxModule } from "../inbox/inbox.module";
import { AccountClockController } from "../test-tools/account-clock.controller";
import { AccountsController } from "./accounts.controller";
import { AccountsService } from "./accounts.service";
import { CleanupService } from "./cleanup.service";
import { EmailCodes } from "./email-codes";

/** Contas do cadastro: cadastro, confirmação, códigos de e-mail, relógio da conta e limpeza. */
@Module({
  imports: [InboxModule],
  controllers: [AccountsController, AccountClockController],
  providers: [AccountsService, EmailCodes, CleanupService],
  exports: [AccountsService, EmailCodes],
})
export class AccountsModule {}
