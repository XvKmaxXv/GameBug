import { describe, expect, it } from "vitest";
import type { BugPacks } from "../../src/bugs/bugs.module";
import type { CustomPacksService } from "../../src/bugs/custom-packs.service";
import type { CustomUsersService } from "../../src/users/custom-users.service";
import { AdminPacksController } from "../../src/admin/admin-packs.controller";

const vazio = { list: () => Promise.resolve([]) };

describe("AdminPacksController.list", () => {
  it("pacote fixo sem usuário de teste dono → erro claro (não um TypeError de null)", async () => {
    const controller = new AdminPacksController(
      vazio as unknown as CustomPacksService,
      vazio as unknown as CustomUsersService,
      { sem_dono: ["CAT_BUSCA_LENTA"] } as unknown as BugPacks,
    );
    await expect(controller.list()).rejects.toThrow("Pacote fixo sem usuário de teste: sem_dono");
  });
});
