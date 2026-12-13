import type { INestApplication } from "@nestjs/common";
import { buildAdminOpenApiDocument, buildOpenApiDocument } from "../configure-app";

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

/**
 * Os documentos versionados (`openapi.json` e `openapi-admin.json`): chaves ordenadas, 2 espaços e
 * quebra de linha no fim.
 */
export function renderOpenApi(app: INestApplication, doc: "publico" | "admin" = "publico"): string {
  const documento = doc === "admin" ? buildAdminOpenApiDocument(app) : buildOpenApiDocument(app);
  return `${JSON.stringify(sortKeys(documento), null, 2)}\n`;
}
