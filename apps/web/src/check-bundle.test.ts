// @vitest-environment node
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";

// O Vitest roda a partir de apps/web.
const SCRIPT = join(process.cwd(), "scripts", "check-bundle.mjs");
const dirs: string[] = [];

function distCom(conteudo: string): string {
  const dir = mkdtempSync(join(tmpdir(), "gb-dist-"));
  dirs.push(dir);
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "assets", "index-abc.js"), conteudo);
  return dir;
}

function rodar(dir: string): { code: number; out: string } {
  try {
    const out = execFileSync(process.execPath, [SCRIPT, dir], { encoding: "utf8", stdio: "pipe" });
    return { code: 0, out };
  } catch (e) {
    const err = e as { status: number; stdout: string; stderr: string };
    return { code: err.status, out: `${err.stdout}${err.stderr}` };
  }
}

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe("checagem do bundle", () => {
  test("bundle limpo passa (o presentationId pode aparecer)", () => {
    const r = rodar(distCom('const a="5c1e9a07d3b24f68";console.log("Sua sessão expirou.")'));
    expect(r.code, r.out).toBe(0);
  });

  test("código de bug no bundle falha", () => {
    const r = rodar(distCom('const x="AUTH_LOGOUT_NAO_REVOGA";'));
    expect(r.code).toBe(1);
    expect(r.out).toContain("AUTH_LOGOUT_NAO_REVOGA");
  });

  test("sintoma de bug no bundle falha", () => {
    const r = rodar(distCom('const x="Logout: sessão continua válida";'));
    expect(r.code).toBe(1);
    expect(r.out).toContain("Logout: sessão continua válida");
  });

  test("dist inexistente falha", () => {
    expect(rodar(join(tmpdir(), "gb-nao-existe-123")).code).toBe(1);
  });
});
