/** 429 do limite de requisições por IP (só no site publicado), com os segundos do `Retry-After`. */
export const msgLimiteRequisicoes = (segundos: number) =>
  `Muitas requisições deste endereço. Tente de novo em ${segundos} s.`;
