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

| Código                             | Área         | Tipo           | Escopo | Sintoma                                              | Quem tem                                                                                   |
| ---------------------------------- | ------------ | -------------- | ------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `AUTH_LOGOUT_NAO_REVOGA`           | autenticacao | api            | sessao | Logout: sessão continua válida                       | `auth_bug_user`, contas `@auth-bug.test`, sorteio do `chaos_user`                          |
| `AUTH_INATIVIDADE_IGNORADA`        | autenticacao | funcional      | sessao | Sessão: inatividade não desloga                      | idem                                                                                       |
| `AUTH_RENOVACAO_INSTAVEL`          | autenticacao | intermitente   | sessao | Sessão: renovação falha de vez em quando             | idem                                                                                       |
| `AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO` | autenticacao | acessibilidade | sessao | Login: aviso de sessão expirada não é anunciado      | idem (frontend, `presentationId` `5c1e9a07d3b24f68`)                                       |
| `AUTH_CODIGO_RESET_EXPIRA_CEDO`    | autenticacao | funcional      | conta  | Senha: código de recuperação expira antes do prazo   | contas `@auth-bug.test`                                                                    |
| `AUTH_EMAIL_DUPLICADO`             | autenticacao | validacao      | conta  | Cadastro: e-mail duplicado aceito                    | contas `@auth-bug.test`                                                                    |
| `CAT_CAPA_TROCADA`                 | catalogo     | visual         | sessao | Catálogo: capa de jogo trocada                       | `visual_bug_user`, sorteio do `chaos_user` (frontend, `presentationId` `a83f20c6d1b94e57`) |
| `CAT_PRECO_CORTADO`                | catalogo     | visual         | sessao | Catálogo: preço cortado no card                      | `visual_bug_user`, sorteio (frontend, `3d9e71b0c5a2f846`)                                  |
| `CAT_ESTRELAS_ARREDONDADAS`        | catalogo     | visual         | sessao | Catálogo: estrelas não batem com a nota              | `visual_bug_user`, sorteio (frontend, `e6047bd29c13a5f8`)                                  |
| `CAT_BUSCA_LENTA`                  | catalogo     | desempenho     | sessao | Catálogo: busca demora para responder                | `slow_user`, sorteio                                                                       |
| `CAT_AVALIACOES_LENTAS`            | catalogo     | desempenho     | sessao | Catálogo: avaliações demoram para carregar           | `slow_user`, sorteio                                                                       |
| `CAT_LISTA_FALHA_INTERMITENTE`     | catalogo     | intermitente   | sessao | Catálogo: lista de jogos falha de vez em quando      | `flaky_user`, sorteio                                                                      |
| `CAT_AVALIACAO_DUPLICADA`          | catalogo     | intermitente   | sessao | Catálogo: avaliação aparece duplicada                | `flaky_user`, sorteio                                                                      |
| `CAT_FILTRO_PRECO_EXCLUSIVO`       | catalogo     | calculo        | sessao | Catálogo: filtro de preço exclui o valor limite      | só sorteio do `chaos_user` (seed `cat-0002`)                                               |
| `CAT_ORDEM_NOTA_DESEMPATE`         | catalogo     | funcional      | sessao | Catálogo: desempate da ordem por nota invertido      | só sorteio do `chaos_user` (seed `cat-0003`)                                               |
| `CAT_TOTAL_ERRADO`                 | catalogo     | api            | sessao | Catálogo: total de jogos da listagem incorreto       | só sorteio do `chaos_user` (seed `cat-0004`)                                               |
| `CHK_CUPOM_ACUMULA_PROMO`          | checkout     | calculo        | sessao | Carrinho: cupom aplicado sobre jogos em promoção     | `checkout_bug_user`, sorteio do `chaos_user`                                               |
| `CHK_TOTAL_CENTAVO`                | checkout     | calculo        | sessao | Carrinho: total diferente por 1 centavo com cupom    | idem                                                                                       |
| `CHK_ACEITA_JOGO_COMPRADO`         | checkout     | funcional      | sessao | Carrinho: jogo já comprado pode ser comprado de novo | idem                                                                                       |
| `CHK_UMAVEZ_REUTILIZAVEL`          | checkout     | funcional      | sessao | Checkout: cupom de uso único vale mais de uma vez    | idem                                                                                       |
| `CHK_VALIDADE_PASSADA`             | checkout     | validacao      | sessao | Checkout: cartão vencido é aceito                    | idem (frontend, `presentationId` `396098738f7d43ec`)                                       |
| `CHK_CUPOM_CAIXA_ESPACO`           | checkout     | validacao      | sessao | Carrinho: cupom recusado por caixa ou espaço         | idem                                                                                       |
| `CHK_CONTADOR_DESATUALIZADO`       | checkout     | visual         | sessao | Carrinho: contador do ícone não diminui ao remover   | idem (frontend, `1f66f3e118956384`)                                                        |
| `CHK_CUPOM_LENTO`                  | checkout     | desempenho     | sessao | Carrinho: aplicar cupom demora sem indicação         | idem (frontend, `df1c9e14b46a73dc`)                                                        |
| `CHK_PAGAMENTO_DUPLICADO`          | checkout     | intermitente   | sessao | Checkout: pagamento cobrado em duplicidade           | idem (frontend, `3245e7451d3bc928`)                                                        |
| `CHK_ERROS_SEM_ANUNCIO`            | checkout     | acessibilidade | sessao | Checkout: erros do formulário não são anunciados     | idem (frontend, `4b65b37e359e494e`)                                                        |
| `CHK_STATUS_201_VIRA_200`          | checkout     | api            | sessao | Checkout: status HTTP da criação do pedido incorreto | idem                                                                                       |
| `CHK_PEDIDO_SEM_DESCONTO`          | checkout     | api            | sessao | Pedidos: detalhe sem o desconto do cupom             | idem                                                                                       |

### Como reproduzir os bugs da compra (`checkout_bug_user`, que tem os 12)

Todos os 12 ficam ligados no login do `checkout_bug_user`. O `qa_user` serve de comparação.

| Bug                          | Como reproduzir                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CHK_CUPOM_ACUMULA_PROMO`    | Ponha no carrinho um jogo em promoção e aplique `BEMVINDO10`. Certo: "Este cupom não vale para jogos em promoção.". Com o bug, o cupom é aceito. Com um jogo em promoção e um sem, o desconto sai sobre o subtotal inteiro, e não só sobre o item sem promoção                                                                                                                                                                   |
| `CHK_TOTAL_CENTAVO`          | Aplique `UMAVEZ` num carrinho em que o desconto de cada item tem fração de centavo. Exemplo: Vale dos Ecos (`vale-dos-ecos`) e Noite sem Lua (`noite-sem-lua`), R$ 79,90 cada, subtotal R$ 159,80. Certo: desconto R$ 23,97 e total R$ 135,83. Com o bug: desconto R$ 23,96 e total R$ 135,84 (15% de R$ 79,90 é R$ 11,985, truncado em R$ 11,98 em cada item). Com `BEMVINDO10` os preços do catálogo não têm fração de centavo |
| `CHK_ACEITA_JOGO_COMPRADO`   | Abra o detalhe de um dos 2 jogos já comprados (biblioteca inicial). Certo: "Na sua biblioteca", desativado. Com o bug, `na_biblioteca` vem `false` em `GET /api/games/{id}`, o "Comprar" fica ativo, o jogo entra no carrinho e o pagamento conclui e cobra de novo (a biblioteca segue com uma entrada, os pedidos mostram as duas compras)                                                                                     |
| `CHK_UMAVEZ_REUTILIZAVEL`    | Compre algo com `UMAVEZ` (pedido pago). Num segundo carrinho, aplique `UMAVEZ` de novo. Certo: 409 "Você já usou este cupom.". Com o bug, é aceito e dá desconto no segundo pedido pago                                                                                                                                                                                                                                          |
| `CHK_VALIDADE_PASSADA`       | No checkout com cartão, informe validade vencida em relação ao relógio da sessão (ex.: `01/20`). Certo: erro de validade. Com o bug, a tela não acusa e a API aprova. Mês `13` continua recusado                                                                                                                                                                                                                                 |
| `CHK_CUPOM_CAIXA_ESPACO`     | Aplique `bemvindo10` ou `BEMVINDO10 ` (com espaço). Certo: aceito. Com o bug: 422 "Cupom inválido."                                                                                                                                                                                                                                                                                                                              |
| `CHK_CONTADOR_DESATUALIZADO` | Ponha 2 jogos no carrinho e remova um. O número do ícone no cabeçalho continua 2 até recarregar. Adicionar atualiza normalmente                                                                                                                                                                                                                                                                                                  |
| `CHK_CUPOM_LENTO`            | Aplique qualquer código, válido ou não. `POST /api/cart/coupon` leva 8 s, e o botão "Aplicar" não mostra "Aplicando..." nem desativa                                                                                                                                                                                                                                                                                             |
| `CHK_PAGAMENTO_DUPLICADO`    | Na 2ª compra por cartão aprovado da sessão (a 4ª, a 6ª...), dê clique duplo em "Pagar" (a tela não desativa o botão e gera chave nova a cada clique). Pela API: dois `POST /api/checkout` com `Idempotency-Key` diferentes em menos de 3 s. Resultado: dois pedidos pagos iguais. Pix e cartão recusado não contam                                                                                                               |
| `CHK_ERROS_SEM_ANUNCIO`      | No checkout, tente pagar com campos inválidos. Os erros aparecem, mas sem `aria-invalid`/`aria-describedby`, sem anúncio no leitor de tela e sem foco no primeiro erro                                                                                                                                                                                                                                                           |
| `CHK_STATUS_201_VIRA_200`    | Pague um pedido novo: `POST /api/checkout` responde 200 em vez de 201                                                                                                                                                                                                                                                                                                                                                            |
| `CHK_PEDIDO_SEM_DESCONTO`    | Pague um pedido com cupom e abra `GET /api/orders/{id}`: falta o campo `desconto_cupom`. A lista e a tela do detalhe seguem certas                                                                                                                                                                                                                                                                                               |

### Seeds do `chaos_user` para os bugs fora de pacote (Etapa 3, 26 sorteáveis, `CHAOS_BUG_COUNT=5`)

As seeds de `CHAOS_SEEDS` (em `definitions/catalog.ts`) sorteiam cada bug abaixo, junto com outros 4. Valem para o catálogo de bugs da Etapa 3 (as da Etapa 2 eram `cat-0001`, `cat-0002` e `cat-0004`): uma etapa nova que acrescente bugs muda o sorteio, e as seeds precisam ser recalculadas (o teste `catalog-definitions.spec.ts` acusa).

| Bug                          | Seed       |
| ---------------------------- | ---------- |
| `CAT_FILTRO_PRECO_EXCLUSIVO` | `cat-0002` |
| `CAT_ORDEM_NOTA_DESEMPATE`   | `cat-0003` |
| `CAT_TOTAL_ERRADO`           | `cat-0004` |
