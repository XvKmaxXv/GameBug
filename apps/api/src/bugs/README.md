# Módulo de bugs

> ⚠️ Os desvios deste módulo são PROPOSITAIS. Este é o gabarito do ambiente de treino de QA. Não corrija, não remova e não 'limpe' nenhum bug sem pedido explícito do Matheus.

Este módulo guarda o **catálogo de bugs plantados** do GameBug, os **pacotes** dos usuários fixos, o **motor de sorteio** do `chaos_user` e a codificação **opaca** dos bugs que o frontend precisa conhecer. O servidor é o único que sabe quais bugs estão ativos: nenhum código ou nome de bug sai em rota não-admin.

## Arquivos

| Arquivo        | Para quê                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------ |
| `catalog.ts`   | Tipos (`BugDefinition`, `BugType`, `Severity`, `BugScope`), a classe `BugCatalog` e o `CATALOG` global |
| `active.ts`    | `isActive` tipado (o que o código de produto usa), `BugCode`, `accountBugCodes` e `AUTH_BUG_DOMAIN`    |
| `definitions/` | Definições dos bugs, um arquivo por área (`definitions/<area>.ts`), reunidas em `definitions/index.ts` |
| `packs.ts`     | Pacotes fixos (`PACKS`) e `validatePacks`                                                              |
| `engine.ts`    | `newSeed`, `draw` (sorteio determinístico), `roll` (intermitência determinística) e `isActive`         |
| `opaque.ts`    | `tokenFor` e `frontendTokens`: os 32 tokens opacos que o navegador recebe                              |

## Como criar um bug

1. **Documente o comportamento correto** em `docs/produto/` (se ainda não estiver).
2. **Defina o bug** em `definitions/<area>.ts`, exportando um `BugDefinition`:
   - `code` em `MAIÚSCULAS_COM_UNDERSCORE` (ex.: `CART_TOTAL_IGNORES_DISCOUNT`);
   - `area`, `type`, `severity`, `description` (o que está errado, só para o gabarito);
   - `symptom`: frase pública e **única** (ex.: "Carrinho: valor total incorreto");
   - `scope`: `"sessao"` (ativado pelo login; entra no sorteio do `chaos_user`) ou `"conta"` (fluxos sem login, ativado pelo perfil da conta; fora do sorteio);
   - `frontend: true` se a variação acontece no navegador, com `presentationId`: 16 hexadecimais **aleatórios** (`openssl rand -hex 8`), sem relação com o código.
3. **Registre** a definição na lista de `definitions/index.ts`. O `CATALOG` rejeita código ou sintoma duplicado.
4. **Use** o bug só via `isActive(sessãoOuConta, "CODIGO", env)` de `active.ts` (acrescente o código em `BugCode`), no ponto exato do desvio. No frontend, o site só conhece o `presentationId` (em `apps/web/src/presentation/ids.ts`, com nome neutro) e compara `sha256(nonce:presentationId)` com os tokens de `/api/session/flags`; nunca escreva o código nem o sintoma do bug no bundle.
   Para comportamento intermitente, use `roll(seed, chave, contador)`, nunca `Math.random`.
5. **Associe** o bug aos pacotes em `packs.ts` (se for de um usuário fixo).
6. **Teste** o bug ligado (o desvio aparece) e desligado (o comportamento é o correto, igual ao `qa_user`).
7. **Atualize** a tabela-gabarito abaixo.

## Gabarito

| Código                             | Área         | Tipo           | Escopo | Sintoma                                            | Quem tem                                                          |
| ---------------------------------- | ------------ | -------------- | ------ | -------------------------------------------------- | ----------------------------------------------------------------- |
| `AUTH_LOGOUT_NAO_REVOGA`           | autenticacao | api            | sessao | Logout: sessão continua válida                     | `auth_bug_user`, contas `@auth-bug.test`, sorteio do `chaos_user` |
| `AUTH_INATIVIDADE_IGNORADA`        | autenticacao | funcional      | sessao | Sessão: inatividade não desloga                    | idem                                                              |
| `AUTH_RENOVACAO_INSTAVEL`          | autenticacao | intermitente   | sessao | Sessão: renovação falha de vez em quando           | idem                                                              |
| `AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO` | autenticacao | acessibilidade | sessao | Login: aviso de sessão expirada não é anunciado    | idem (frontend, `presentationId` `5c1e9a07d3b24f68`)              |
| `AUTH_CODIGO_RESET_EXPIRA_CEDO`    | autenticacao | funcional      | conta  | Senha: código de recuperação expira antes do prazo | contas `@auth-bug.test`                                           |
| `AUTH_EMAIL_DUPLICADO`             | autenticacao | validacao      | conta  | Cadastro: e-mail duplicado aceito                  | contas `@auth-bug.test`                                           |
