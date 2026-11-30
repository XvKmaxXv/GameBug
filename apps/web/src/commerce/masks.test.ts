import { describe, expect, test } from "vitest";
import { maskCard, maskCpf, maskCvv, maskExpiry } from "./masks";

describe("máscaras", () => {
  test("CPF", () => {
    expect(maskCpf("52998224725")).toBe("529.982.247-25");
    expect(maskCpf("529.982.247-25")).toBe("529.982.247-25");
    expect(maskCpf("5299")).toBe("529.9");
    expect(maskCpf("529982247")).toBe("529.982.247");
    expect(maskCpf("5299822472599")).toBe("529.982.247-25");
    expect(maskCpf("")).toBe("");
  });

  test("cartão", () => {
    expect(maskCard("4111111111111111")).toBe("4111 1111 1111 1111");
    expect(maskCard("4111 1111 1111 1111")).toBe("4111 1111 1111 1111");
    expect(maskCard("4111-1111-1111-1111")).toBe("4111 1111 1111 1111");
    expect(maskCard("41111")).toBe("4111 1");
    expect(maskCard("41111111111111112222")).toBe("4111 1111 1111 1111");
  });

  test("validade", () => {
    expect(maskExpiry("1230")).toBe("12/30");
    expect(maskExpiry("12/30")).toBe("12/30");
    expect(maskExpiry("12")).toBe("12");
    expect(maskExpiry("123")).toBe("12/3");
    expect(maskExpiry("123099")).toBe("12/30");
  });

  test("CVV", () => {
    expect(maskCvv("1a2b")).toBe("12");
    expect(maskCvv("12345")).toBe("123");
  });
});
