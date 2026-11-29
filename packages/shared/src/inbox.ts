import { z } from "zod";
import { emailSchema } from "./auth";

/** Query de `GET /api/inbox` e `DELETE /api/inbox`. */
export const inboxQuerySchema = z.object({ to: emailSchema });

/** Uma mensagem da caixa de e-mail simulada. */
export const inboxMessageSchema = z.object({
  id: z.string().uuid(),
  para: z.string(),
  assunto: z.string(),
  corpo_texto: z.string(),
  corpo_html: z.string(),
  links: z.array(z.string()),
  /** Código de 6 dígitos, quando o e-mail tiver um. */
  codigo: z.string().nullable(),
  enviado_em: z.string().datetime({ offset: true }),
  lido: z.boolean(),
});
export type InboxMessage = z.infer<typeof inboxMessageSchema>;
