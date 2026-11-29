import type { INestApplication } from "@nestjs/common";
import { buildOpenApiDocument } from "../configure-app";

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, sortKeys((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}

/** O openapi.json versionado: chaves ordenadas, 2 espaços e quebra de linha no fim. */
export function renderOpenApi(app: INestApplication): string {
  return `${JSON.stringify(sortKeys(buildOpenApiDocument(app)), null, 2)}\n`;
}
