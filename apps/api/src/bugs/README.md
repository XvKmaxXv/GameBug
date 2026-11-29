# Módulo de bugs

> ⚠️ Os desvios deste módulo são PROPOSITAIS. Este é o gabarito do ambiente de treino de QA. Não corrija, não remova e não 'limpe' nenhum bug sem pedido explícito do Matheus.

Este módulo guarda o **catálogo de bugs plantados** do GameBug, os **pacotes** dos usuários fixos, o **motor de sorteio** do `chaos_user` e a codificação **opaca** dos bugs que o frontend precisa conhecer. O servidor é o único que sabe quais bugs estão ativos: nenhum código ou nome de bug sai em rota não-admin.

## Arquivos

| Arquivo        | Para quê                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------ |
| `catalog.ts`   | Tipos (`BugDefinition`, `BugType`, `Severity`), a classe `BugCatalog` e o `CATALOG` global             |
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
   - `frontend: true` se a variação acontece no navegador (aí ele recebe um token opaco).
3. **Registre** a definição na lista de `definitions/index.ts`. O `CATALOG` rejeita código ou sintoma duplicado.
4. **Use** o bug só via `isActive(session, "CODIGO", env)` no ponto exato do desvio. No frontend, compare com `tokenFor(nonce, código)` gerado no servidor; nunca escreva o código do bug no bundle.
   Para comportamento intermitente, use `roll(seed, chave, contador)`, nunca `Math.random`.
5. **Associe** o bug aos pacotes em `packs.ts` (se for de um usuário fixo).
6. **Teste** o bug ligado (o desvio aparece) e desligado (o comportamento é o correto, igual ao `qa_user`).
7. **Atualize** a tabela-gabarito abaixo.

## Gabarito

| Código                     | Área | Tipo | Sintoma | Usuários |
| -------------------------- | ---- | ---- | ------- | -------- |
| _(nenhum bug nesta etapa)_ |      |      |         |          |
