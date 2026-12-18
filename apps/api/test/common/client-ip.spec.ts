import type { Request } from "express";
import { describe, expect, it } from "vitest";
import { clientIp } from "../../src/common/client-ip";

const req = (ip: string | undefined, remoteAddress: string | undefined) =>
  ({ ip, socket: { remoteAddress } }) as unknown as Request;

describe("clientIp", () => {
  it("usa o req.ip (já resolvido pelo trust proxy)", () => {
    expect(clientIp(req("10.0.0.1", "172.18.0.5"))).toBe("10.0.0.1");
  });

  it("sem req.ip, usa o endereço do socket, e não um balde comum", () => {
    expect(clientIp(req(undefined, "172.18.0.5"))).toBe("172.18.0.5");
  });

  it("sem nenhum dos dois: 'desconhecido'", () => {
    expect(clientIp(req(undefined, undefined))).toBe("desconhecido");
  });
});
