import type { TestSession } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { AreasService, MAX_GRAVADAS } from "../../src/areas/areas.service";
import type { PrismaService } from "../../src/prisma/prisma.service";

function servico() {
  const createMany = vi.fn((_args: { data: { at: Date; realAt: Date }[] }) => Promise.resolve({ count: 1 }));
  const prisma = { sessionEvent: { createMany } } as unknown as PrismaService;
  return { service: new AreasService(prisma), createMany };
}
const sessao = (n: number) => ({ id: `s-${n}`, clockOffsetSeconds: 3600 }) as TestSession;

describe("AreasService", () => {
  it("grava uma vez por sessão e área; a hora da sessão fica a um deslocamento exato da real", async () => {
    const { service, createMany } = servico();
    await service.record(sessao(1), "catalogo");
    await service.record(sessao(1), "catalogo");
    await service.record(sessao(1), "carrinho");
    expect(createMany).toHaveBeenCalledTimes(2);
    const { at, realAt } = createMany.mock.calls[0]![0].data[0]!;
    expect(at.getTime() - realAt.getTime()).toBe(3_600_000);
  });

  it(`passou de ${MAX_GRAVADAS} gravadas, o memo esvazia e a próxima vai ao banco de novo`, async () => {
    const { service, createMany } = servico();
    for (let i = 0; i < MAX_GRAVADAS; i++) await service.record(sessao(i), "catalogo");
    await service.record(sessao(0), "catalogo");
    expect(createMany).toHaveBeenCalledTimes(MAX_GRAVADAS);
    // A 10.001ª esvazia o memo antes de se guardar: a sessão 0 volta ao banco (e o banco não duplica).
    await service.record(sessao(MAX_GRAVADAS), "catalogo");
    await service.record(sessao(0), "catalogo");
    expect(createMany).toHaveBeenCalledTimes(MAX_GRAVADAS + 2);
  });
});
