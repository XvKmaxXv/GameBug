# GameBug — Polimento final: Plano de Implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** fechar as pendências das faixas A, B e C do spec (`docs/superpowers/specs/2026-12-13-polimento-design.md`). É o último trabalho do projeto.

**Arquitetura:** não há peça nova. Cada task é um lote de correções pequenas numa área, cada uma com o seu commit.

**Stack:** a mesma. Nenhuma dependência nova sem necessidade.

**Spec:** `docs/superpowers/specs/2026-12-13-polimento-design.md`. Leia as seções 2, 3 e 5 antes de começar.

## Restrições globais

- **Os bugs plantados não mudam.** Não mexa em `apps/api/src/bugs/` nem nas variações de apresentação do web, a não ser para preservá-las. Item que só aparece com um bug ligado: pule e registre no relatório.
- **Confirme antes de corrigir:** leia o código e reproduza o problema. Se já estiver resolvido, anote "já resolvido" e siga.
- **Um item, um commit pequeno.** Conventional Commits em pt-BR, **sem atribuição do Claude**. Com mudança de comportamento, o teste vem primeiro e precisa falhar (RED) antes da correção.
- Problem Details com `detail` em pt-BR, validação → 422. O `openapi.json` e o `openapi-admin.json` ficam em dia (`openapi:export`/`openapi:check`). O `check:bundle` fica limpo.
- `docs/produto/` descreve só o comportamento correto e precisa concordar com o código.
- **Nunca rodar dois processos de teste da API ao mesmo tempo no `db-test`.** Nunca `docker compose down -v` no projeto `gamebug`.
- Item que custe mais de cerca de 45 minutos ou peça decisão de produto: pule e registre no relatório, com o motivo.
- No fim de cada task: as suítes inteiras da área tocada, mais `lint`, `typecheck` e `format:check`.

## Review Focus

1. **Bug plantado alterado sem querer** por uma correção de comportamento comum, como ordenação, datas, validação ou foco. O teste do bug, com ele ligado, continua passando.
2. **Mensagem em pt-BR**: a mensagem nova cobre todos os casos do campo, e não só o exemplo.
3. **Ordenação numérica** de `GB-xxxx` e `AS-xxxx` também acima de 9999 e 99999.
4. **Datas exibidas em Brasília** (`America/Sao_Paulo`), inclusive perto da meia-noite UTC.
5. **Teclado e foco** nos componentes mexidos: Esc, Tab e a volta do foco.

---

### Task 1: API — contrato e validação

**Files:** conforme cada item, em `apps/api/src/**`, `packages/shared/src/**` e `apps/api/test/**`, mais o `openapi.json` reexportado.

Itens (a origem entre parênteses):
1. `PORT` e `CHAOS_BUG_COUNT` aceitam `""`, `"0x10"` e `"1e3"`: aceitar só inteiro decimal (E0).
2. `preco_max=` vazio vira R$ 0: tratar como "sem filtro" (E2).
3. `pagina=abc` nas avaliações dá mensagem do Zod em inglês: mensagem em pt-BR. O mesmo vale para `preferencias: "x"` no PATCH do perfil. Procure outros `z.coerce`/`z.number` públicos sem mensagem (E2, E6).
4. O Swagger não tem 401 em `/api/genres` e `/api/platforms`: confira se essas rotas exigem login de fato, e documente o que é verdade (E2).
5. O Swagger não mostra o enum 3/7/14 dos dias de aluguel (E4). O refine do PATCH `{}` tem o path vazio (E4).
6. O exemplo de `/plans` traz 10/20 fixos: derivar dos dados (E5).
7. `IncidentCreateDto` é cópia à mão do `incidentCreateSchema`: gerar a partir do schema, ou ter um teste que prova que os dois batem, com os defaults 30 e 3000 documentados (E7). `end()` durante o aviso de manutenção deixa `fim < inicio` no DTO (E7).
8. `de > ate` no admin é detectado pelo texto da mensagem: usar um código ou um issue path (E8).
9. `bugs/tokens.ts` tem o aviso "desvios PROPOSITAIS" mesmo sem bugs: ajustar o comentário (E8). O SQL do README é cópia de `SCHEMA_EXAMPLES`: um teste que prova que os dois batem (E8).
10. O comentário de `env.ts` sobre `RATE_LIMIT_LOGIN_PER_MINUTE` diz "login e cadastro": listar as 6 rotas (E9).
11. `sessions.service` usa `realNow()` direto em vez do `REAL_NOW` injetado (E7).

- [ ] Para cada item: confirmar → teste (RED) → corrigir → teste (GREEN) → commit.
- [ ] `openapi:export`/`openapi:check`, a suíte da API, `lint`, `typecheck` e `format:check`.

### Task 2: API — dados e corridas

**Files:** conforme cada item.

1. A ordenação por número em texto: os pedidos `GB-` (quebra a partir de GB-10000) e as cobranças `AS-` (quebra depois de AS-9999). Ordenar numericamente, com teste para 9999 → 10000 → 100000 (E3, E5).
2. O reset sem `FOR UPDATE` na sessão: a corrida reset × 1ª leitura pode duplicar os pedidos iniciais. Seguir a regra "travar a linha da sessão primeiro" e comentá-la em `initial-state.ts` (E3, E7).
3. Avaliações simultâneas do `qa_user` (E2): pôr `SELECT ... FOR UPDATE` na linha da sessão dentro da transação, se a verificação e a gravação ainda forem separadas. As fixas empatadas ficam "fixa-10" antes de "fixa-9": ordenar numericamente.
4. A busca casa através da fronteira entre nome e descrição ("aurora uma") e não junta espaços duplos (E2). Corrigir conforme `docs/produto/04-catalogo.md`.
5. `?volta=/\example.com` faz um login bem-sucedido mostrar erro: rejeitar `\` ou comparar a origem, e voltar para `/` (E1).
6. A caixa de e-mail ordena por `sentAt`, que é o relógio da conta: ordenar por `createdAt` (E1).
7. Os tokens de renovação usados nunca são apagados: entram na limpeza horária do `CleanupService`. Os usados e os vencidos há mais de 1 dia, em hora real (E1).
8. O `agora` do checkout vem da sessão da requisição e não do banco: ler o relógio dentro da transação (E3).
9. O alcance da assinatura numa transação com o timeout padrão (5 s) dá P2028 num avanço de anos: subir o `timeout` ou usar `MAX(numero)` (E5). Cancelar uma assinatura `pendente` deixa `pendenteDesde`, `motivoRecusa` e `proximaCobranca` na linha: limpar (E5).
10. O multer sem limite de `fields`/`parts`; o catch-all transforma um erro interno do parser em 422 (E6).
11. O PATCH do perfil contra um reset simultâneo dá 500 (E6). Os incidentes: check-then-insert no 409 com dois POSTs simultâneos (E7).
12. `/session/flags` ignora `BUGS_ENABLED` em sessões criadas antes de um restart com os bugs desligados (E1): o `BUGS_ENABLED=false` atual vence.
13. `logger.error` com o objeto cru em outros pontos (grep), como em `checkout.service.ts` (E8).
14. `req.ip ?? ""` no limite de requisições: usar `req.socket.remoteAddress` como reserva (E9).

- [ ] Mesmo ciclo da Task 1.

### Task 3: Web — catálogo, compra, aluguel e assinatura

1. Valores inválidos na URL de `/jogos` (`genero=ACAO`, `plataforma=xbox`, `preco_max=500`) deixam a tela num erro que "Tentar novamente" não resolve: ignorar ou limpar os valores inválidos e mostrar a lista (E2).
2. O detalhe aberto por id numérico (`/jogos/2`) recarrega a página inteira depois de avaliar, e o "Avaliação enviada" some (E2).
3. O contador do comentário conta os espaços das pontas e unidades UTF-16: contar como o servidor (E2). Fazer o mesmo no contador da bio do perfil (E6).
4. Acessibilidade (E2):
   - o carrossel sem botão de pausa e sem `prefers-reduced-motion`;
   - o painel de filtros não prende nem devolve o foco;
   - o slider sem `aria-valuetext`;
   - `aria-label` em elementos sem papel.
5. O botão Comprar fica ativo antes de `/auth/me` e do carrinho carregarem (E3). O clipboard do Pix falha sem aviso (E3).
6. `InboxPage`, `InboxMessagePage` e `MySessionPage` usam `toLocaleString` sem fuso: usar Brasília, como nos pedidos (E3). Centralizar em `format.ts` se fizer sentido (E8).
7. O aluguel (E4):
   - o painel "Alugar" continua aberto quando o jogo entra no carrinho como compra;
   - o diálogo do calendário não bloqueia o fundo;
   - "Data inválida." pisca na 2ª edição;
   - o "Ver carrinho" do checkout é detectado pelo texto do 409.
8. A assinatura (E5):
   - um erro nas cobranças esconde o histórico sem aviso;
   - o selo do plano deve ficar **ao lado** do Comprar (spec da Etapa 5);
   - o texto genérico da aba "Do plano" pisca antes do aviso;
   - o prazo `pendente_desde + 6` está repetido em 2 telas.
9. Os "Tentar de novo" (E7, task 9):
   - na `CheckoutPage`, ele não fica desabilitado durante o envio;
   - o "repetir" da `MySubscription` sobrevive a uma mudança de status;
   - o "Cancelar" da assinatura não tem "Tentar de novo";
   - "Simular pagamento" do Pix sem "Tentar de novo";
   - `RentPanel`/`ProfileForm` reenviam os valores do momento da falha;
   - o retry da avaliação relê só a página 1;
   - a `InboxPage` mostra `erroGenerico` num erro de rede.
10. O `staleTime` de 30 s mostra dados velhos depois de avançar o relógio pela API (E5): invalidar as queries do relógio quando o relógio da sessão muda (`/auth/me` → `agora`).

- [ ] Mesmo ciclo. Depois, a suíte do web, `check:bundle`, `lint`, `typecheck` e `format:check`.

### Task 4: Web — área do usuário, tempo real e sessão

1. A `PlayPage` mantém o estado do jogo anterior ao trocar de slug pela URL, e o tempo de jogo começa a contar na montagem (E6).
2. O `recarregar` do `AuthProvider` desloga a tela se o `/auth/me` falhar por um instante, num erro de rede ou 5xx que não seja 401 (E6).
3. Na lista de desejos, dois arrastes rápidos mandam os PUT em paralelo: serializar (E6).
4. O perfil (E6):
   - o input nativo de arquivo aparece ao lado de "Enviar foto";
   - um erro antigo do avatar fica na tela depois de "Perfil atualizado.".
5. O histórico: uma página além da última mostra a tela vazia sem paginação (E6). A `key` por índice no histórico (E6).
6. O sino (E7):
   - Esc no `document` fecha o painel mesmo dentro de outro diálogo;
   - reabrir sem `?ultimo=` perde as notificações criadas enquanto estava fechado;
   - o timer de um toast removido não é limpo.
7. O banner de manutenção cobre o título no celular. "em 14 segundos" para um aviso de 15 s (E7).
8. "Minha sessão" mostra a hora do relógio em cache até recarregar (E1).
9. O aviso de sessão expirada em `/cadastro` e `/esqueci-senha` com flags velhas (E9): mesma regra do `/login`.
10. `/docs` e `/docs/00-introducao` mostram a mesma página: redirecionar `/docs` para a introdução, ou dar a ela um índice (E0).
11. No admin (E8):
    - o admin importa `inputClass` da LoginPage do site;
    - a busca pode esconder caixas marcadas na edição;
    - textos fixos em `format.ts`.

- [ ] Mesmo ciclo da Task 3.

### Task 5: nginx e docs

1. nginx: `/api` sem barra cai no 404 do site. Deve ir para a API, ou para um 404 em Problem Details (E0).
2. nginx: o 413 tem o `detail` fixo de "10 MB" para qualquer rota. Deixar genérico, ou confirmar que só existe upload de 10 MB (E6).
3. `docs/produto/08-area-do-usuario.md`: a tabela da API sem os 404/422 por rota (E6).
4. `docs/produto/09-notificacoes-e-incidentes.md` (E7):
   - o sino faz `GET /auth/me` a cada abertura;
   - uma sessão parada que expirou vai para `/login?expirou=1` em cerca de 10 s;
   - uma página parada percebe a queda em cerca de 8 a 12 s.
5. O gabarito: a linha `RNT_DIAS_RESTANTES_NEGATIVO` ainda termina com "Com o bug: −2" (E4). Conferir o texto contra o comportamento.
6. O guia: a mesma seed só reproduz os mesmos bugs dentro da mesma versão do catálogo. Documentar (E0).
7. O README: a nota sobre `NTF_AVISO_ATRASADO` atrasar também o e-mail da conta. Confirme se ainda falta (E7); o gabarito pode citar `INC_STATUS_500` no refresh.
8. Os comentários de `renew`/`addRenewal` não citam o Pix aguardando (E4). JSDoc de `texto` no `CancelDialog` desatualizado (E5).

- [ ] Commit por item. Depois, os testes do web (o `DocsPage` lê os markdown), `format:check` e, se o nginx mudar, rebuild do `web` e `./scripts/smoke.sh`.

### Task 6: Testes internos

1. Esperas fixas trocadas por `waitFor` ou por um sinal:
   - `REPLAY_ALL`/`LIVE_OFF` (20 ms);
   - o teste "starts after early DELETE" (`setTimeout(1200)`);
   - os testes do `AuthProvider` (50 ms).
   (E7, E9.)
2. Duplicados ou fracos:
   - "catálogo sorteável tem 50" repetido em 4 specs;
   - o teste "26" duplicado;
   - o teste de concorrência com nome errado;
   - `TABLE_WIDE` não afirma a classe;
   - o teste do `SUB_ASSINAR_LENTO` só confere o sleep mockado;
   - o `openapi-meta` confere `security` só nas rotas de Assinatura, e o "example" em qualquer parte;
   - `db.spec.ts` só confere a string de configuração;
   - o teste de surpresas compara pela posição na lista.
   (E3, E5, E6, E7, E8.)
3. Lacunas (E3, E5, E6, E7, E9):
   - validade/CVV no schema;
   - `chargeDay`/`planIncludes`;
   - o regex de `dia`;
   - reorder/remove com duplicatas e `jogo_ids` sem máximo;
   - o e2e do histórico com pedido expirado, aluguel e misto;
   - o erro de rede em pedidos e biblioteca;
   - o `no-leak` com `teste_gratis: true` e com 503/lentidão/queda;
   - o `MutationCache.onError`;
   - `inert` no `AppLayout`;
   - "login conta no geral";
   - a exclusão do limite nas rotas admin com cookie;
   - o logout no celular;
   - a cleanup com dados na sessão recente;
   - o `MAX_GRAVADAS`;
   - hops=1 com `X-Forwarded-Proto` "https, http".
4. O `smoke.sh` depende da ordem das chaves e conta `jogo_id` com grep (E3, E4).
5. O `ORDER BY relname` depende da collation (E8).

- [ ] Commit por grupo. Depois, as suítes da API e do web inteiras, uma de cada vez.

### Task 7: Verificação final

- [ ] `docker compose up --build -d` e `./scripts/smoke.sh`.
- [ ] No navegador (127.0.0.1:8180), com o `qa_user`:
  - catálogo com filtros e URL inválida;
  - detalhe e avaliação;
  - carrinho, checkout e pedido;
  - aluguel;
  - assinatura;
  - perfil e lista de desejos;
  - sino;
  - menu;
  - "Minha sessão" depois de avançar o relógio;
  - `/docs`.
  Nenhum erro no console, fora os 401 esperados sem sessão.
- [ ] Com o `chaos_user` e uma seed, e com 2 usuários de bug à escolha: confirmar no admin que os bugs da sessão aparecem e que um deles se reproduz como descrito no gabarito.
- [ ] `lint`, `typecheck`, `format:check`, `test` (API e web, um de cada vez) e `openapi:check`.
