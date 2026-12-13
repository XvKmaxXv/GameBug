export * from "./admin";
export * from "./auth";
export * from "./catalog";
export * from "./commerce";
export * from "./inbox";
export * from "./locator-policy";
export * from "./profile";
export * from "./rate-limit";
export * from "./realtime";
export * from "./rental-dates";
export * from "./seed";
export * from "./subscription";
export * from "./subscription-dates";
export * from "./test-tools";
export * from "./wishlist";

/** Formato de erro da API (Problem Details, RFC 9457). */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  errors?: { campo: string; mensagem: string }[];
}
