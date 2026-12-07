import { describe, expect, it } from "vitest";
import { detectImageType } from "../../src/profile/image-type";

describe("detectImageType", () => {
  it("reconhece PNG, JPEG e WebP pelos cabeçalhos mínimos", () => {
    expect(detectImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(detectImageType(Buffer.from([0xff, 0xd8, 0xff]))).toBe("image/jpeg");
    expect(detectImageType(Buffer.from("RIFF\0\0\0\0WEBP", "latin1"))).toBe("image/webp");
  });

  it("rejeita texto, vazio, WAV e GIF", () => {
    expect(detectImageType(Buffer.from("olá"))).toBeNull();
    expect(detectImageType(Buffer.alloc(0))).toBeNull();
    expect(detectImageType(Buffer.from("RIFF\0\0\0\0WAVE", "latin1"))).toBeNull();
    expect(detectImageType(Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBeNull();
  });
});
