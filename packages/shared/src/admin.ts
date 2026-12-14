import { z } from "zod";
import { seedSchema } from "./seed";
import { INCIDENT_TYPES } from "./realtime";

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

/** Sessão inexistente no admin (ou id que não é UUID). */
export const MSG_ADMIN_SESSAO_NAO_ENCONTRADA = "Sessão não encontrada.";
/** Filtro da lista de sessões com `de` depois de `ate`. */
export const MSG_ADMIN_DATAS_INVERTIDAS = "A data inicial não pode ser depois da final.";
/** Marca (`params.motivo` do issue) do `de` depois de `ate`: a API decide por ela, e não pelo texto. */
export const MOTIVO_ADMIN_DATAS_INVERTIDAS = "datas_invertidas";
/** Sessões por página na lista do admin. */
export const ADMIN_SESSOES_POR_PAGINA = 20;

/** `AAAA-MM-DD` que existe no calendário (2026-02-30 não passa). */
const dataDoFiltro = (campo: string) =>
  z
    .string({ invalid_type_error: `${campo} precisa ser um texto` })
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${campo} precisa ser uma data no formato AAAA-MM-DD`)
    .refine((v) => {
      const [a, m, d] = v.split("-").map(Number) as [number, number, number];
      const data = new Date(Date.UTC(a, m - 1, d));
      return data.getUTCFullYear() === a && data.getUTCMonth() === m - 1 && data.getUTCDate() === d;
    }, `${campo} precisa ser uma data que existe`);

/**
 * Query de `GET /api/admin/sessions`. `usuario` e `seed` são exatos (`usuario` também casa o e-mail de
 * uma conta do cadastro). `de` e `ate` são dias inclusivos no horário de Brasília.
 */
export const adminSessionsQuerySchema = z
  .object({
    usuario: z
      .string({ invalid_type_error: "usuario precisa ser um texto" })
      .min(1, "usuario não pode ser vazio")
      .max(254, "usuario pode ter no máximo 254 caracteres")
      .optional(),
    seed: seedSchema.optional(),
    de: dataDoFiltro("de").optional(),
    ate: dataDoFiltro("ate").optional(),
    pagina: z.coerce
      .number({ invalid_type_error: "pagina precisa ser um número inteiro" })
      .int("pagina precisa ser um número inteiro")
      .min(1, "pagina precisa ser no mínimo 1")
      .default(1),
  })
  .superRefine((v, ctx) => {
    if (v.de !== undefined && v.ate !== undefined && v.de > v.ate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["de"],
        message: MSG_ADMIN_DATAS_INVERTIDAS,
        params: { motivo: MOTIVO_ADMIN_DATAS_INVERTIDAS },
      });
    }
  });
export type AdminSessionsQuery = z.infer<typeof adminSessionsQuerySchema>;

/** Uma linha da lista de sessões. Horários em hora real. */
export const adminSessionRowSchema = z.object({
  id: z.string().uuid(),
  usuario: z.string(),
  inicio: instante,
  ultimo_acesso: instante,
  seed: z.string().nullable(),
  /** Quantidade de bugs da sessão. */
  bugs: z.number().int(),
  /** Pelas regras corretas da Etapa 1 (revogação, inatividade e duração máxima), sem olhar bugs. */
  status: z.enum(["ativa", "encerrada"]),
  /** O motivo gravado da revogação ou o calculado (`inatividade`, `duracao_maxima`); null se ativa. */
  motivo: z.string().nullable(),
});
export type AdminSessionRow = z.infer<typeof adminSessionRowSchema>;

/** Resposta de `GET /api/admin/sessions`: mais novas primeiro, 20 por página. */
export const adminSessionPageSchema = z.object({
  itens: z.array(adminSessionRowSchema),
  pagina: z.number().int(),
  por_pagina: z.literal(ADMIN_SESSOES_POR_PAGINA),
  total: z.number().int(),
});
export type AdminSessionPage = z.infer<typeof adminSessionPageSchema>;

/** Um bug ativo na sessão (ou na conta). Códigos fora do catálogo vêm com os textos vazios. */
export const adminSessionBugSchema = z.object({
  codigo: z.string(),
  area: z.string(),
  tipo: z.string(),
  severidade: z.string(),
  descricao: z.string(),
  sintoma: z.string(),
  frontend: z.boolean(),
  /** A sessão fez alguma requisição da área deste bug. */
  area_exercitada: z.boolean(),
});
export type AdminSessionBug = z.infer<typeof adminSessionBugSchema>;

/** Resposta de `GET /api/admin/sessions/:id`. */
export const adminSessionDetailSchema = adminSessionRowSchema.extend({
  tipo_usuario: z.enum(["qa", "fixed", "chaos", "incident", "proprio", "conta"]),
  /** Deslocamento do relógio da sessão (produto), em segundos. */
  deslocamento_segundos: z.number().int(),
  /** Deslocamento do relógio do login, em segundos. */
  deslocamento_login_segundos: z.number().int(),
  bugs_sessao: z.array(adminSessionBugSchema),
  /** Bugs da conta do cadastro (vazio fora das contas). */
  bugs_conta: z.array(adminSessionBugSchema),
  /** Primeira vez (hora real) em que a sessão exercitou cada área, em ordem. */
  areas: z.array(z.object({ area: z.string(), primeira_vez: instante })),
  incidentes: z.array(
    z.object({
      tipo: z.string(),
      origem: z.enum(["comando", "surpresa"]),
      inicio: instante,
      fim: instante,
      status: z.string(),
    }),
  ),
  /** Resets da caixa de areia e mudanças de relógio, por hora real. */
  eventos: z.array(
    z.object({
      tipo: z.enum(["sandbox_reset", "clock_advance", "clock_reset"]),
      real_em: instante,
      /** O mesmo instante no relógio da sessão. */
      relogio_sessao_em: instante,
      dados: z.record(z.unknown()),
    }),
  ),
  /** Como reproduzir a sessão. */
  reproduzir: z.string(),
});
export type AdminSessionDetail = z.infer<typeof adminSessionDetailSchema>;
export type AdminUserKind = AdminSessionDetail["tipo_usuario"];

/** Áreas, tipos e severidades do catálogo de bugs (um teste da API confere com o catálogo). */
export const ADMIN_BUG_AREAS = [
  "autenticacao",
  "catalogo",
  "checkout",
  "incidentes",
  "notificacoes",
  "profile",
  "rental",
  "subscription",
] as const;
export const ADMIN_BUG_TIPOS = [
  "funcional",
  "calculo",
  "visual",
  "desempenho",
  "intermitente",
  "api",
  "validacao",
  "acessibilidade",
  "resiliencia",
  "data",
] as const;
export const ADMIN_BUG_SEVERIDADES = ["baixa", "media", "alta", "critica"] as const;

/** Um bug do catálogo, como o admin o vê. */
export const adminBugSchema = z.object({
  codigo: z.string(),
  area: z.enum(ADMIN_BUG_AREAS),
  tipo: z.enum(ADMIN_BUG_TIPOS),
  severidade: z.enum(ADMIN_BUG_SEVERIDADES),
  descricao: z.string(),
  sintoma: z.string(),
  frontend: z.boolean(),
  escopo: z.enum(["sessao", "conta"]),
  /** Pacotes que contêm o bug: os fixos (na ordem dos pacotes), depois os próprios (por nome). */
  pacotes: z.array(z.string()),
});
export type AdminBug = z.infer<typeof adminBugSchema>;

/** Resposta de `GET /api/admin/bugs`. */
export const adminBugsSchema = z.object({
  /** Tamanho do catálogo. */
  total: z.number().int(),
  /** Bugs que o sorteio do `chaos_user` pode escolher (escopo sessão). */
  sorteaveis: z.number().int(),
  itens: z.array(adminBugSchema),
  seeds_conhecidas: z.object({
    /** As seeds só valem com `CHAOS_BUG_COUNT` igual a 5. */
    valem: z.boolean(),
    chaos_bug_count: z.number().int(),
    itens: z.array(z.object({ codigo: z.string(), seed: z.string() })),
  }),
});
export type AdminBugs = z.infer<typeof adminBugsSchema>;

/** Query de `GET /api/admin/chaos`. */
export const adminChaosQuerySchema = z.object({ seed: seedSchema });
export type AdminChaosQuery = z.infer<typeof adminChaosQuerySchema>;

/** Resposta de `GET /api/admin/chaos`: o que o `chaos_user` recebe com a seed. */
export const adminChaosSchema = z.object({
  seed: z.string(),
  chaos_bug_count: z.number().int(),
  /** Com `false` o login não dá bugs; `bugs` mostra o sorteio mesmo assim. */
  bugs_enabled: z.boolean(),
  bugs: z.array(adminBugSchema),
  /** Surpresas sorteadas, em segundos desde o login (hora real). */
  surpresas: z.array(
    z.object({
      tipo: z.enum(INCIDENT_TYPES),
      aviso_segundos: z.number().nullable(),
      inicio_segundos: z.number(),
      fim_segundos: z.number(),
      atraso_ms: z.number().int().nullable(),
    }),
  ),
});
export type AdminChaos = z.infer<typeof adminChaosSchema>;

/** Resposta de `GET /api/admin/screens`: as telas do site e a classe de localizadores de cada uma. */
export const adminScreensSchema = z.object({
  telas: z.array(
    z.object({
      /** Rota do site (ou um pedaço comum, como `cabecalho`). */
      rota: z.string(),
      classificacao: z.enum(["com_testid", "sem_nada"]),
    }),
  ),
});
export type AdminScreens = z.infer<typeof adminScreensSchema>;

/** Resposta de `GET /api/admin/schema`: tabelas do banco, a conexão (sem a senha) e consultas de exemplo. */
export const adminSchemaSchema = z.object({
  tabelas: z.array(
    z.object({
      nome: z.string(),
      /** Comentário `///` do model no schema.prisma. */
      descricao: z.string().nullable(),
      colunas: z.array(
        z.object({
          nome: z.string(),
          /** Tipo do PostgreSQL (`format_type`), como `text[]` ou `timestamp(3) with time zone`. */
          tipo: z.string(),
          nulo: z.boolean(),
          /** Expressão do valor padrão, como o PostgreSQL a guarda. */
          padrao: z.string().nullable(),
          /** Comentário `///` do campo no schema.prisma. */
          descricao: z.string().nullable(),
        }),
      ),
    }),
  ),
  conexao: z.object({
    host: z.string(),
    porta: z.number().int(),
    banco: z.string(),
    /** Comando para abrir o psql dentro do contêiner do banco. A senha nunca vem aqui. */
    comando: z.string(),
  }),
  exemplos: z.array(z.object({ titulo: z.string(), sql: z.string() })),
});
export type AdminSchema = z.infer<typeof adminSchemaSchema>;
