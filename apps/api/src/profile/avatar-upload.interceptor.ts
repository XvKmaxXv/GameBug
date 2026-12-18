import {
  type CallHandler,
  type ExecutionContext,
  HttpStatus,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import { UPLOAD_MAX_BYTES } from "@gamebug/shared";
import type { NextFunction, Request, Response } from "express";
import multer, { MulterError } from "multer";
import type { Observable } from "rxjs";
import { DADOS_INVALIDOS } from "../commerce/cards";
import { ProblemException } from "../common/problem-details.filter";
import { ARQUIVO_AUSENTE, ENVIO_GRANDE_DEMAIS } from "./rules";

// A rota só usa o arquivo: poucos campos de texto, e pequenos (o padrão do busboy aceita campos de 1 MB e
// partes sem limite, tudo em memória).
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: UPLOAD_MAX_BYTES, files: 1, fields: 5, fieldSize: 1024, parts: 6 },
}).single("arquivo");

/**
 * Erros do busboy (o parser do multer) causados pelo corpo enviado, ou pelo cliente que desistiu no meio.
 * Qualquer outro erro é interno e segue para o filtro (500). O busboy não tem código de erro: a regra depende
 * do texto das mensagens do busboy 1.6.0 (o do pnpm-lock.yaml, via multer 2.5.0) e dos "Request ..." do
 * multer. Ao atualizar um dos dois, confira as mensagens (o teste do avatar cobre só o caso interno).
 */
const ERRO_DO_ENVIO =
  /^(Malformed |Multipart: |Unexpected end of |Unsupported content type|Missing Content-Type|Request (aborted|closed|error))/;

const semArquivo = () =>
  new ProblemException(HttpStatus.UNPROCESSABLE_ENTITY, DADOS_INVALIDOS, [
    { campo: "arquivo", mensagem: ARQUIVO_AUSENTE },
  ]);

/** Lê o campo `arquivo` do multipart (em memória, até 10 MB) e traduz os erros do multer em Problem Details. */
@Injectable()
export class AvatarUploadInterceptor implements NestInterceptor {
  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const http = context.switchToHttp();
    await new Promise<void>((resolve, reject) => {
      upload(http.getRequest<Request>(), http.getResponse<Response>(), ((err?: unknown) => {
        if (!err) return resolve();
        if (err instanceof MulterError && err.code === "LIMIT_FILE_SIZE") {
          return reject(new ProblemException(HttpStatus.PAYLOAD_TOO_LARGE, ENVIO_GRANDE_DEMAIS));
        }
        // Campo com outro nome, multipart malformado, arquivos ou campos demais: sem imagem utilizável.
        if (err instanceof MulterError || (err instanceof Error && ERRO_DO_ENVIO.test(err.message))) {
          return reject(semArquivo());
        }
        reject(err instanceof Error ? err : new Error("Falha interna ao ler o envio."));
      }) as NextFunction);
    });
    return next.handle();
  }
}
