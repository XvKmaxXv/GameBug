import { describe, expect, it } from "vitest";
import { connectionInfo } from "../../src/admin/schema-info";

describe("connectionInfo", () => {
  it("tira host, porta e banco da URL e monta o comando do psql, sem a senha", () => {
    const info = connectionInfo("postgresql://u:segredo@db:5432/gb");
    expect(info).toEqual({
      host: "db",
      porta: 5432,
      banco: "gb",
      comando: "docker compose exec db psql -U u -d gb",
    });
    expect(JSON.stringify(info)).not.toContain("segredo");
  });

  it("usa a porta 5432 quando a URL não traz porta e ignora os parâmetros", () => {
    expect(connectionInfo("postgres://gamebug:x@localhost/gamebug?schema=public")).toEqual({
      host: "localhost",
      porta: 5432,
      banco: "gamebug",
      comando: "docker compose exec db psql -U gamebug -d gamebug",
    });
  });
});
