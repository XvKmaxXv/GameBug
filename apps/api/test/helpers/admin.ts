import request from "supertest";
import { expect } from "vitest";

/** Senha do admin no ambiente de teste (`testEnv`). */
export const SENHA_ADMIN = "admin-teste";

type Server = Parameters<typeof request>[0];

/** Login do admin pela API; devolve o par `gb_admin=...` para o cabeçalho Cookie. */
export async function adminCookie(server: Server): Promise<string> {
  const r = await request(server).post("/api/admin/login").send({ usuario: "admin", senha: SENHA_ADMIN });
  expect(r.status, `login do admin: ${r.text}`).toBe(200);
  const raw = r.headers["set-cookie"] as unknown as string[] | string | undefined;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list.find((c) => c.startsWith("gb_admin="))!.split(";")[0]!;
}
