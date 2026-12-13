import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderOpenApi } from "../src/openapi/render";
import { createTestApp } from "./helpers/create-test-app";

describe("snapshot do OpenAPI", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => app.close());

  it("snapshot atualizado", () => {
    const versionado = readFileSync(join(process.cwd(), "openapi.json"), "utf8");
    expect(renderOpenApi(app), "openapi.json desatualizado: rode pnpm --filter api openapi:export").toBe(
      versionado,
    );
  });

  it("snapshot do admin atualizado", () => {
    const versionado = readFileSync(join(process.cwd(), "openapi-admin.json"), "utf8");
    expect(
      renderOpenApi(app, "admin"),
      "openapi-admin.json desatualizado: rode pnpm --filter api openapi:export",
    ).toBe(versionado);
  });

  it("chaves ordenadas e indentação de 2 espaços", () => {
    const texto = renderOpenApi(app);
    expect(texto.endsWith("\n")).toBe(true);
    const doc = JSON.parse(texto) as Record<string, unknown>;
    expect(Object.keys(doc)).toEqual([...Object.keys(doc)].sort());
    expect(texto.split("\n")[1]).toMatch(/^ {2}"/);
  });
});
