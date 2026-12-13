import { z } from "zod";

/** Login errado do admin (mesma mensagem para usuário e senha). */
export const MSG_ADMIN_CREDENCIAL = "Usuário ou senha inválidos.";
/** Tentativas erradas demais do mesmo IP. */
export const MSG_ADMIN_TENTATIVAS = "Muitas tentativas. Tente de novo em 1 minuto.";
/** Rota do admin sem o cookie do admin (ou com um token do produto). */
export const MSG_ADMIN_LOGIN = "Faça login como admin.";

/** Nomes próprios criados pelo admin (pacotes e usuários de teste). */
export const ADMIN_NAME_REGEX = /^[a-z][a-z0-9_]{2,29}$/;

const texto = (campo: string, max: number) =>
  z
    .string({ required_error: `${campo} é obrigatório`, invalid_type_error: `${campo} precisa ser um texto` })
    .min(1, `${campo} é obrigatório`)
    .max(max, `${campo} pode ter no máximo ${max} caracteres`);

/** Corpo de `POST /api/admin/login`. */
export const adminLoginSchema = z
  .object({
    usuario: texto("usuario", 64),
    senha: texto("senha", 128),
  })
  .strict();
export type AdminLogin = z.infer<typeof adminLoginSchema>;

/** Resposta do login e de `GET /api/admin/me`. */
export const adminMeSchema = z.object({
  usuario: z.literal("admin"),
  /** Quando o login do admin vence, em hora real (8 h depois do login, sem renovação). */
  expira_em: z.string().datetime({ offset: true }),
});
export type AdminMe = z.infer<typeof adminMeSchema>;

/** Pacote próprio com nome repetido (entre os fixos e os próprios). */
export const MSG_ADMIN_PACOTE_REPETIDO = "Já existe um pacote com esse nome.";
/** Pacote fixo alterado ou excluído. */
export const MSG_ADMIN_PACOTE_FIXO = "Pacotes fixos não podem ser alterados.";
/** Pacote próprio inexistente (PUT/DELETE). */
export const MSG_ADMIN_PACOTE_NAO_ENCONTRADO = "Pacote não encontrado.";
/** Usuário de teste com nome repetido (fixo, `admin` ou próprio). */
export const MSG_ADMIN_USUARIO_REPETIDO = "Já existe um usuário com esse nome.";
/** Usuário fixo removido. */
export const MSG_ADMIN_USUARIO_FIXO = "Usuários fixos não podem ser removidos.";
/** Usuário próprio inexistente. */
export const MSG_ADMIN_USUARIO_NAO_ENCONTRADO = "Usuário não encontrado.";
/** Pacote ainda usado por um usuário próprio (o primeiro em ordem alfabética). */
export const msgAdminPacoteEmUso = (usuario: string) => `Pacote em uso por ${usuario}.`;
/** Bug que não existe ou não é de escopo sessão. */
export const msgAdminBugInvalido = (codigo: string) =>
  `Bug inexistente ou fora do escopo de sessão: ${codigo}.`;
/** Bug repetido na lista do pacote. */
export const msgAdminBugRepetido = (codigo: string) => `Bug repetido: ${codigo}.`;
/** Pacote do usuário próprio que não existe (nem fixo nem próprio). */
export const msgAdminPacoteDoUsuario = (nome: string) => `Pacote não encontrado: ${nome}.`;

/** Máximo de bugs num pacote próprio: o total de bugs sorteáveis (escopo sessão). */
export const ADMIN_PACK_MAX_BUGS = 74;

const nomeProprio = (campo: string) =>
  z
    .string({ required_error: `${campo} é obrigatório`, invalid_type_error: `${campo} precisa ser um texto` })
    .regex(
      ADMIN_NAME_REGEX,
      `${campo} precisa ter de 3 a 30 caracteres: letras minúsculas, números e _, começando por letra`,
    );

const bugsDoPacote = z
  .array(z.string({ invalid_type_error: "cada bug precisa ser um texto" }), {
    required_error: "bugs é obrigatório",
    invalid_type_error: "bugs precisa ser uma lista",
  })
  .min(1, "escolha pelo menos 1 bug")
  .max(ADMIN_PACK_MAX_BUGS, `um pacote tem no máximo ${ADMIN_PACK_MAX_BUGS} bugs`);

/** Corpo de `POST /api/admin/packs`. */
export const adminPackCreateSchema = z.object({ nome: nomeProprio("nome"), bugs: bugsDoPacote }).strict();
export type AdminPackCreate = z.infer<typeof adminPackCreateSchema>;

/** Corpo de `PUT /api/admin/packs/:nome`. */
export const adminPackUpdateSchema = z.object({ bugs: bugsDoPacote }).strict();
export type AdminPackUpdate = z.infer<typeof adminPackUpdateSchema>;

/** Corpo de `POST /api/admin/users`. */
export const adminUserCreateSchema = z
  .object({
    usuario: nomeProprio("usuario"),
    pacote: z
      .string({ required_error: "pacote é obrigatório", invalid_type_error: "pacote precisa ser um texto" })
      .min(1, "pacote é obrigatório"),
  })
  .strict();
export type AdminUserCreate = z.infer<typeof adminUserCreateSchema>;

const instante = z.string().datetime({ offset: true });

/** Pacote próprio, com os usuários próprios que o usam (em ordem alfabética). */
export const adminCustomPackSchema = z.object({
  nome: z.string(),
  /** Códigos dos bugs, ordenados. */
  bugs: z.array(z.string()),
  usuarios: z.array(z.string()),
  criado_em: instante,
});
export type AdminCustomPack = z.infer<typeof adminCustomPackSchema>;

/** Resposta de `GET /api/admin/packs`: os fixos (somente leitura) e os próprios (por nome). */
export const adminPacksSchema = z.object({
  fixos: z.array(z.object({ nome: z.string(), usuario: z.string(), bugs: z.array(z.string()) })),
  proprios: z.array(adminCustomPackSchema),
});
export type AdminPacks = z.infer<typeof adminPacksSchema>;

/** Usuário de teste próprio. `ultima_sessao`: o início da sessão mais recente com esse nome. */
export const adminCustomUserSchema = z.object({
  usuario: z.string(),
  pacote: z.string(),
  criado_em: instante,
  ultima_sessao: instante.nullable(),
});
export type AdminCustomUser = z.infer<typeof adminCustomUserSchema>;

/** Resposta de `GET /api/admin/users`: usuários fixos, próprios e as contas do cadastro. */
export const adminUsersSchema = z.object({
  fixos: z.array(
    z.object({
      usuario: z.string(),
      tipo: z.enum(["qa", "fixed", "chaos", "incident"]),
      pacote: z.string().nullable(),
    }),
  ),
  proprios: z.array(adminCustomUserSchema),
  contas: z.array(
    z.object({ email: z.string(), status: z.enum(["pendente", "ativa"]), criado_em: instante }),
  ),
});
export type AdminUsers = z.infer<typeof adminUsersSchema>;
