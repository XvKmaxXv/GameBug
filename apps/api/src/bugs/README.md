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

| Código                             | Área         | Tipo           | Escopo | Sintoma                                            | Quem tem                                                                                   |
| ---------------------------------- | ------------ | -------------- | ------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `AUTH_LOGOUT_NAO_REVOGA`           | autenticacao | api            | sessao | Logout: sessão continua válida                     | `auth_bug_user`, contas `@auth-bug.test`, sorteio do `chaos_user`                          |
| `AUTH_INATIVIDADE_IGNORADA`        | autenticacao | funcional      | sessao | Sessão: inatividade não desloga                    | idem                                                                                       |
| `AUTH_RENOVACAO_INSTAVEL`          | autenticacao | intermitente   | sessao | Sessão: renovação falha de vez em quando           | idem                                                                                       |
| `AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO` | autenticacao | acessibilidade | sessao | Login: aviso de sessão expirada não é anunciado    | idem (frontend, `presentationId` `5c1e9a07d3b24f68`)                                       |
| `AUTH_CODIGO_RESET_EXPIRA_CEDO`    | autenticacao | funcional      | conta  | Senha: código de recuperação expira antes do prazo | contas `@auth-bug.test`                                                                    |
| `AUTH_EMAIL_DUPLICADO`             | autenticacao | validacao      | conta  | Cadastro: e-mail duplicado aceito                  | contas `@auth-bug.test`                                                                    |
| `CAT_CAPA_TROCADA`                 | catalogo     | visual         | sessao | Catálogo: capa de jogo trocada                     | `visual_bug_user`, sorteio do `chaos_user` (frontend, `presentationId` `a83f20c6d1b94e57`) |
| `CAT_PRECO_CORTADO`                | catalogo     | visual         | sessao | Catálogo: preço cortado no card                    | `visual_bug_user`, sorteio (frontend, `3d9e71b0c5a2f846`)                                  |
| `CAT_ESTRELAS_ARREDONDADAS`        | catalogo     | visual         | sessao | Catálogo: estrelas não batem com a nota            | `visual_bug_user`, sorteio (frontend, `e6047bd29c13a5f8`)                                  |
| `CAT_BUSCA_LENTA`                  | catalogo     | desempenho     | sessao | Catálogo: busca demora para responder              | `slow_user`, sorteio                                                                       |
| `CAT_AVALIACOES_LENTAS`            | catalogo     | desempenho     | sessao | Catálogo: avaliações demoram para carregar         | `slow_user`, sorteio                                                                       |
| `CAT_LISTA_FALHA_INTERMITENTE`     | catalogo     | intermitente   | sessao | Catálogo: lista de jogos falha de vez em quando    | `flaky_user`, sorteio                                                                      |
| `CAT_AVALIACAO_DUPLICADA`          | catalogo     | intermitente   | sessao | Catálogo: avaliação aparece duplicada              | `flaky_user`, sorteio                                                                      |
| `CAT_FILTRO_PRECO_EXCLUSIVO`       | catalogo     | calculo        | sessao | Catálogo: filtro de preço exclui o valor limite    | só sorteio do `chaos_user` (seed `cat-0004`)                                               |
| `CAT_ORDEM_NOTA_DESEMPATE`         | catalogo     | funcional      | sessao | Catálogo: desempate da ordem por nota invertido    | só sorteio do `chaos_user` (seed `cat-0001`)                                               |
| `CAT_TOTAL_ERRADO`                 | catalogo     | api            | sessao | Catálogo: total de jogos da listagem incorreto     | só sorteio do `chaos_user` (seed `cat-0002`)                                               |

### Seeds do `chaos_user` para os bugs fora de pacote (Etapa 2, `CHAOS_BUG_COUNT=5`)

As seeds de `CHAOS_SEEDS` (em `definitions/catalog.ts`) sorteiam cada bug abaixo, junto com outros 4. Valem para o catálogo de bugs da Etapa 2: uma etapa nova que acrescente bugs muda o sorteio, e as seeds precisam ser recalculadas (o teste `catalog-definitions.spec.ts` acusa).

| Bug                          | Seed       |
| ---------------------------- | ---------- |
| `CAT_ORDEM_NOTA_DESEMPATE`   | `cat-0001` |
| `CAT_TOTAL_ERRADO`           | `cat-0002` |
| `CAT_FILTRO_PRECO_EXCLUSIVO` | `cat-0004` |
