import type { INestApplication, Type } from "@nestjs/common";
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from "@nestjs/swagger";
import { DIAS_ALUGUEL_DESCRICAO, MSG_ADMIN_LOGIN, msgLimiteRequisicoes, RENTAL_DAYS } from "@gamebug/shared";
import type { NextFunction, Request, Response } from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { Logger } from "nestjs-pino";
import { cleanupOpenApiDoc, ZodValidationPipe } from "nestjs-zod";
import { z } from "zod";
import { AdminAuthService } from "./admin/admin-auth.service";
import { ADMIN_COOKIE, adminTokenFrom } from "./admin/admin-cookie";
import { AdminModule } from "./admin/admin.module";
import { AppModule } from "./app.module";
import { ProblemDetailsFilter } from "./common/problem-details.filter";
import { sendProblem } from "./common/problem-response";
import { PUBLIC_ORIGIN_SETTING } from "./common/public-origin";
import { mensagensPtBr } from "./common/zod-pt-br";
import { ENV } from "./config/env.module";
import type { Env } from "./config/env";

/** Tags do Swagger, na ordem em que aparecem. Tags sem rotas são aceitas. */
export const OPENAPI_TAGS = [
  {
    name: "Autenticação",
    description: "Login, logout, renovação de token, cadastro e recuperação de senha.",
  },
  { name: "Catálogo", description: "Jogos, busca, filtros, detalhes e avaliações." },
  { name: "Carrinho e Checkout", description: "Carrinho, cupons, finalização da compra e pedidos." },
  { name: "Aluguel", description: "Aluguéis ativos e expirados, e renovação." },
  { name: "Assinatura", description: "Planos, assinatura atual, upgrade, downgrade e cancelamento." },
  { name: "Biblioteca", description: 'Jogos acessíveis ao usuário e o "Jogar" simulado.' },
  { name: "Perfil", description: "Dados do usuário, preferências e avatar." },
  { name: "Lista de desejos", description: "Jogos desejados e a ordem da lista." },
  { name: "Caixa de e-mail", description: "Caixa de e-mail simulada: o site nunca envia e-mail de verdade." },
  { name: "Notificações", description: "Notificações da sessão, inclusive as enviadas em tempo real." },
  {
    name: "Ferramentas de teste",
    description:
      "Ferramentas para preparar cenários de teste: reset da caixa de areia da sessão, relógio de teste e incidentes. Não fazem parte do produto.",
  },
  { name: "Sistema", description: "Saúde e configuração da aplicação." },
] as const;

const SWAGGER_PATH = "api/docs";
const OPENAPI_PATH = "/api/openapi.json";
const REDOC_VERSION = "2.5.0";
const ADMIN_SWAGGER_PATH = "api/admin/docs";
const ADMIN_OPENAPI_PATH = "api/admin/openapi.json";
const ADMIN_OPENAPI_YAML_PATH = "api/admin/openapi.yaml";

/** Módulos do produto: os imports do AppModule que são classe (os dinâmicos não têm rotas), menos o admin. */
export function publicModules(): Type[] {
  const imports = (Reflect.getMetadata("imports", AppModule) ?? []) as unknown[];
  return imports.filter((m): m is Type => typeof m === "function" && m !== AdminModule);
}

/** Rotas públicas fora do limite de requisições por IP (as do admin nem entram no documento público). */
const SEM_LIMITE = ["/api/health"];

/** O 429 do limite por IP, igual em todas as rotas limitadas. */
const LIMITE_429 = {
  description: "Limite de requisições do site publicado (desligado ao rodar localmente).",
  headers: {
    "Retry-After": {
      description: "Segundos até liberar.",
      schema: { type: "integer", example: 42 },
    },
  },
  content: {
    "application/json": {
      schema: { $ref: "#/components/schemas/ProblemDetailsDto" },
      example: {
        type: "about:blank",
        title: "Muitas requisições",
        status: 429,
        detail: msgLimiteRequisicoes(42),
      },
    },
  },
};

/** Põe o enum 3/7/14 nos `dias` do aluguel, marcados pela descrição (o refine não vira enum sozinho). */
function withRentalDaysEnum(doc: OpenAPIObject): OpenAPIObject {
  type Propriedade = { description?: string; type?: string; enum?: unknown[] };
  for (const componente of Object.values(doc.components?.schemas ?? {})) {
    const props = (componente as { properties?: Record<string, Propriedade> }).properties ?? {};
    for (const prop of Object.values(props)) {
      if (prop.description !== DIAS_ALUGUEL_DESCRICAO) continue;
      prop.type = "integer";
      prop.enum = [...RENTAL_DAYS];
    }
  }
  return doc;
}

/** Acrescenta o 429 do limite a todas as operações, menos as que ficam fora dele. */
function withRateLimitResponse(doc: OpenAPIObject): OpenAPIObject {
  for (const [path, item] of Object.entries(doc.paths)) {
    if (SEM_LIMITE.includes(path)) continue;
    for (const method of ["get", "put", "post", "delete", "patch", "options", "head", "trace"] as const) {
      const op = item[method];
      if (op) op.responses = { ...op.responses, "429": LIMITE_429 };
    }
  }
  return doc;
}

/** Documento OpenAPI público (sem as rotas de admin). Reutilizado pelo export do snapshot. */
export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const builder = new DocumentBuilder()
    .setTitle("GameBug API")
    .setDescription(
      "API do GameBug, um **ambiente de treino de QA**: site de jogos fictícios para praticar testes " +
        "manuais, de interface e de API. Este documento descreve o **comportamento correto** (o contrato). " +
        "Jogos, pagamentos e dados são fictícios: não use dados reais.\n\n" +
        "Erros seguem o padrão Problem Details (RFC 9457), em `application/problem+json`. " +
        "Dados inválidos respondem **422**.",
    )
    .setVersion("0.1.0")
    .addBearerAuth({ type: "http", scheme: "bearer", bearerFormat: "JWT" }, "bearer");
  for (const tag of OPENAPI_TAGS) builder.addTag(tag.name, tag.description);
  return withRateLimitResponse(
    withRentalDaysEnum(
      cleanupOpenApiDoc(
        SwaggerModule.createDocument(app, builder.build(), {
          include: publicModules(),
          deepScanRoutes: true,
        }),
      ),
    ),
  );
}

/** Documento OpenAPI do admin: só as rotas do AdminModule. Revela o gabarito, por isso fica atrás do login. */
export function buildAdminOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle("GameBug Admin API")
    .setDescription(
      "API do **painel do dono** do GameBug. Não faz parte do treino de QA: revela o **gabarito** " +
        "(os bugs ativos de cada sessão, o catálogo de bugs, os pacotes e a prévia do sorteio do `chaos_user`).\n\n" +
        "Todas as rotas, menos o login, exigem o cookie `gb_admin`, gravado pelo `POST /api/admin/login`. " +
        "Tokens e cookies dos usuários de teste não valem aqui. " +
        "Erros seguem o padrão Problem Details (RFC 9457), em `application/problem+json`. " +
        "Dados inválidos respondem **422**.",
    )
    .setVersion("0.1.0")
    .addTag("Admin", "Login do admin, sessões, bugs, pacotes, usuários de teste, telas e esquema do banco.")
    .addCookieAuth(ADMIN_COOKIE, { type: "apiKey", in: "cookie" }, "admin")
    .build();
  return cleanupOpenApiDoc(SwaggerModule.createDocument(app, config, { include: [AdminModule] }));
}

function redocHtml(): string {
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>GameBug API — ReDoc</title>
  </head>
  <body>
    <redoc spec-url="${OPENAPI_PATH}"></redoc>
    <script src="https://cdn.redoc.ly/redoc/v${REDOC_VERSION}/bundles/redoc.standalone.js"></script>
  </body>
</html>`;
}

/** Configuração comum da API: usada pelo main.ts e pelos testes. */
export function configureApp(app: INestApplication): void {
  const env = app.get<Env>(ENV);

  app.useLogger(app.get(Logger));
  app.setGlobalPrefix("api");
  // Mensagens padrão do Zod em pt-BR (as dos schemas continuam valendo).
  z.setErrorMap(mensagensPtBr);
  app.useGlobalPipes(new ZodValidationPipe());
  app.useGlobalFilters(new ProblemDetailsFilter());

  const http = app.getHttpAdapter().getInstance() as {
    disable(setting: string): void;
    set(key: string, value: unknown): void;
  };
  http.disable("x-powered-by");
  // IP e protocolo reais: só os N últimos saltos de X-Forwarded-* são confiáveis (0 = ignora os cabeçalhos).
  http.set("trust proxy", env.TRUST_PROXY_HOPS);
  // Origem dos links dos e-mails: a configurada, nunca a do cliente (ver publicOrigin).
  http.set(PUBLIC_ORIGIN_SETTING, env.PUBLIC_ORIGIN);

  // ReDoc: página própria, com CSP que libera só o script do ReDoc (CDN) e os workers dele.
  app.use(
    "/api/redoc",
    helmet({
      hsts: false,
      contentSecurityPolicy: {
        directives: {
          scriptSrc: ["'self'", "https://cdn.redoc.ly"],
          workerSrc: ["'self'", "blob:"],
          styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
          imgSrc: ["'self'", "data:", "https:"],
        },
      },
    }),
  );
  app.use((req: Request, res: Response, next: () => void) => {
    if (req.path === "/api/redoc" || req.path === "/api/redoc/") {
      res.type("html").send(redocHtml());
      return;
    }
    next();
  });
  // Sem HSTS aqui: quem manda é o Caddy do modo publicação, só no domínio público (nunca em localhost,
  // onde o HSTS grudaria no nome e quebraria o modo local em http).
  app.use(helmet({ hsts: false }));
  app.use(cookieParser());

  app.enableCors({ origin: env.CORS_ORIGINS.length > 0 ? env.CORS_ORIGINS : false, credentials: true });

  // Portão das docs do admin: sem um gb_admin válido, 401 (as docs revelam o gabarito).
  // Registrado antes do SwaggerModule.setup do admin, e depois do cookieParser.
  const adminAuth = app.get(AdminAuthService);
  app.use(
    [`/${ADMIN_SWAGGER_PATH}`, `/${ADMIN_OPENAPI_PATH}`, `/${ADMIN_OPENAPI_YAML_PATH}`],
    (req: Request, res: Response, next: NextFunction) => {
      const token = adminTokenFrom(req);
      void (token ? adminAuth.verify(token) : Promise.resolve(null)).then((claims) => {
        if (!claims) return sendProblem(res, 401, MSG_ADMIN_LOGIN);
        // As docs revelam o gabarito: o navegador não guarda cópia (nem para o botão Voltar após o logout).
        res.setHeader("Cache-Control", "no-store");
        next();
      }, next);
    },
  );

  SwaggerModule.setup(SWAGGER_PATH, app, () => buildOpenApiDocument(app), {
    jsonDocumentUrl: OPENAPI_PATH.slice(1),
    yamlDocumentUrl: "api/openapi.yaml",
    customSiteTitle: "GameBug API — Swagger",
    swaggerOptions: { persistAuthorization: true },
  });

  SwaggerModule.setup(ADMIN_SWAGGER_PATH, app, () => buildAdminOpenApiDocument(app), {
    jsonDocumentUrl: ADMIN_OPENAPI_PATH,
    yamlDocumentUrl: ADMIN_OPENAPI_YAML_PATH,
    customSiteTitle: "GameBug Admin — Swagger",
  });
}
