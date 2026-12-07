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

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: UPLOAD_MAX_BYTES, files: 1 },
}).single("arquivo");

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
        // Campo com outro nome, multipart malformado ou arquivos demais: sem imagem utilizável.
        reject(semArquivo());
      }) as NextFunction);
    });
    return next.handle();
  }
}
