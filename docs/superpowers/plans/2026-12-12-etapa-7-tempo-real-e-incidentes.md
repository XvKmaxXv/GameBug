# GameBug — Etapa 7 (Tempo real e incidentes): Plano de Implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para implementar este plano tarefa por tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Objetivo:** entregar:
- notificações em tempo real (SSE), com sino e toasts;
- avisos do produto pelo relógio da sessão;
- cinco incidentes por sessão, sob comando e de surpresa;
- o comportamento correto do site durante as quedas;
- os 12 bugs do `resilience_bug_user`.

**Arquitetura:**
- Duas tabelas novas:
  - `session_notifications`: chave única por sessão e sequência por sessão;
  - `session_incidents`: agenda e estado dos incidentes, em hora real.
  - Mais o contador `notification_seq` em `test_sessions`.
- `apps/api/src/incidents/`:
  - `schedule.ts`: agenda de surpresas, pura, pela seed;
  - `IncidentsService`: estado, comando, transições;
  - `IncidentMiddleware`: efeito por sessão, antes das rotas;
  - o controller das rotas de incidente em `/api/test`.
- `apps/api/src/notifications/`:
  - `notices.ts`: avisos devidos, puro;
  - `NotificationsService`: sincroniza, lista, marca, envia e-mail;
  - `RealtimeHub`: publicação em memória por sessão;
  - o controller com o canal SSE;
  - um interceptor que sincroniza depois de cada mutação bem-sucedida.
- **Avisos derivados do banco:** todos os avisos (inclusive pedido pago e cobrança) são **derivados do estado no banco** por uma sincronização idempotente. Não há ganchos dentro de checkout, assinatura ou aluguel.
- No web:
  - `realtime/`: API, provider, canal, sino, toaster;
  - `incidents/`: aviso de página inteira, faixa de manutenção, dica de lentidão;
  - o cliente HTTP ganha `NetworkError` e o evento de indisponibilidade.

**Stack:** a mesma. Nenhuma dependência nova: SSE com `EventSource` nativo e resposta Express crua.

**Spec:** `docs/superpowers/specs/2026-12-12-etapa-7-tempo-real-e-incidentes-design.md`. É a autoridade: leia inteiro, inclusive a seção 12. Os planos das Etapas 5 e 6, e o código deles, mostram os padrões.

## Restrições globais

**Regras das etapas anteriores** (planos das Etapas 0 a 6 e `CLAUDE.md`), que continuam valendo:
- bugs só via `isActive(alvo, código, env)`, com `// ⚠️ Bug proposital (CÓDIGO): ...` no ponto do desvio;
- frontend só por `presentationId`, via `useVariant`, com nomes neutros;
- Problem Details, com validação → 422;
- Swagger e `openapi.json` em dia;
- `check:bundle` limpo;
- migração gerada offline com `prisma migrate diff`;
- commits sem atribuição do Claude.

**Processo:**
- **Nunca rodar dois processos de teste da API ao mesmo tempo no `db-test`.**

**Relógios:**
- Hora real (`realNow()` de `common/real-now.ts`) para tudo de incidente.
- `now(session)` para os avisos e `criada_em`.

**Valores do spec, copiados:**
- **Incidentes:**
  - `segundos`: 1–600, padrão 30;
  - `aviso_segundos`: 0–300, padrão 30, só `manutencao`;
  - `atraso_ms`: 500–10000, padrão 3000, só `lentidao`.
- **Surpresas:**

  | Usuário | Primeira | Intervalo depois do fim | Duração |
  | --- | --- | --- | --- |
  | `unstable_user` | 60–120 s | 120–240 s | 10–30 s |
  | `chaos_user` | 180–300 s | 300–480 s | 10–30 s |

  - horizonte de 2 h;
  - manutenção com 15 s de aviso;
  - lentidão de 2000–5000 ms.
- **Avisos por data:** janela de **24 h** antes do vencimento ou do fim. Painel: **20** mais novas. API: **50**. Sino: contador até **"9+"**.
- **Canal:** comentário `: ping` a cada **15 s**, tick de **5 s**.
- **Toasts:** **6 s**, máximo **3**.
- **Tela:**
  - nova tentativa no `Retry-After`, limitada a **2–10 s**;
  - dica de lentidão depois de **5 s**.
- **Rotas de pagamento** (`pagamento_fora`):
  - `POST /api/checkout`;
  - `POST /api/orders/:id/pix/confirm`;
  - `POST /api/subscription`;
  - `PATCH /api/subscription`;
  - `PUT /api/subscription/card`;
  - `POST /api/subscription/retry`;
  - `POST /api/rentals/:id/renew`.
- **Nunca afetadas por incidente:**
  - prefixos `/api/test/`, `/api/health`, `/api/docs`, `/api/redoc`, `/api/openapi`;
  - `POST /api/auth/login`;
  - requisições sem sessão identificável.

**Mensagens fixas:**

| Situação | Status | Mensagem (`detail`) |
| --- | --- | --- |
| `fora_do_ar` | 503 | "O GameBug está fora do ar no momento. Tente de novo em instantes." |
| `manutencao` | 503 | "Estamos em manutenção. Voltamos em instantes." |
| `pagamento_fora` | 503 | "O pagamento está indisponível no momento. Tente de novo em instantes." |
| Incidente em andamento ao disparar outro | 409 | "Já existe um incidente em andamento nesta sessão." |
| Notificação inexistente ou de outra sessão | 404 | "Notificação não encontrada." |
| Bug `INC_STATUS_500` | 500 | "Erro interno." |

- Os 503 têm `title: "Serviço indisponível"`, o cabeçalho `Retry-After` (segundos inteiros, arredondado para cima, mínimo 1) e o campo extra `motivo`, com valor `"fora_do_ar"`, `"manutencao"` ou `"pagamento_fora"`. A tela decide pelo `motivo`, nunca pelo texto.
- Títulos e mensagens das notificações: tabela da seção 5.1 do spec. Datas em "DD/MM/AAAA" e horas em "HH:MM", horário de Brasília (`formatDayBr` e formatação `America/Sao_Paulo`). Valores em `brl()` de `commerce/emails.ts`.
- Textos da tela: seções 5.2 e 5.7 do spec. Em especial:
  - "Notificações";
  - "Marcar todas como lidas";
  - "Nenhuma notificação por enquanto.";
  - "Fechar";
  - "O GameBug está fora do ar";
  - "Estamos em manutenção";
  - "Tentaremos de novo em N s";
  - "Tentar de novo";
  - "Conexão restabelecida.";
  - "Manutenção em N s";
  - "Isso está demorando mais que o normal.";
  - "Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.".
- **Códigos dos 12 bugs:**
  - `INC_CARRINHO_PERDIDO`, `INC_RETRY_DUPLICA_PEDIDO`, `INC_STATUS_500`, `INC_PEDIDO_FANTASMA`, `INC_LENTIDAO_SEM_FIM`;
  - `NTF_LIDA_NAO_PERSISTE`, `NTF_AVISO_ATRASADO`, `NTF_IGNORA_PREFERENCIA`;
  - `INC_TELA_BRANCA`, `INC_SEM_RECUPERACAO`, `NTF_TOAST_REPETIDO`, `NTF_SEM_ANUNCIO`.
- **`presentationId` dos bugs de frontend e os nomes neutros no web:**

  | Bug | `presentationId` | Nome no web |
  | --- | --- | --- |
  | `INC_TELA_BRANCA` | **`7604bdcbdcdd1eb8`** | `VIEW_DROP` |
  | `INC_SEM_RECUPERACAO` | **`2e2659d3746c7b95`** | `RETRY_MANUAL` |
  | `NTF_TOAST_REPETIDO` | **`43abd80a4445cbc5`** | `REPLAY_ALL` |
  | `NTF_SEM_ANUNCIO` | **`6b9d0c73171aac80`** | `LIVE_OFF` |
- **Localizadores:**
  - com `data-testid`: `header-notificacoes` (botão do sino), `notificacoes-contador`, `notificacoes-painel`, `notificacao-item`, `notificacoes-marcar-todas`;
  - sem `data-testid`: toasts, aviso de página inteira, faixa e alertas.

## Foco de revisão

1. **Isolamento:**
   - duas sessões do `qa_user` ao mesmo tempo, `fora_do_ar` numa → a outra lista o carrinho com 200;
   - um visitante sem login lista `/api/games` com 200;
   - `/api/health` com 200 mesmo com o cookie da sessão caída.
   - Teste na Task 4.
2. **Queda no checkout com a mesma chave:**
   - `queda_conexao` + `POST /api/checkout` (cartão aprovado) → erro de socket no supertest;
   - repetir com a mesma `Idempotency-Key` → 200 e o mesmo `id`;
   - `GET /api/orders` tem 1 pedido novo.
   - Com `INC_RETRY_DUPLICA_PEDIDO`: 201 e outro `id`, 2 pedidos.
   - Teste na Task 4.
3. **Avanço grande do relógio:**
   - avançar 30 dias com o aluguel inicial de 7 dias ativo → só `aluguel_vencido`, sem `aluguel_vencendo`;
   - avançar 6 dias e depois mais 2 → os dois, um de cada;
   - sincronizar duas vezes em paralelo → nenhum duplicado (chave única + `skipDuplicates`).
   - Teste na Task 5.
4. **Reconexão sem perda:**
   - abrir o canal, receber a notificação de seq 1, fechar;
   - criar mais duas;
   - reconectar com `Last-Event-ID: 1` → recebe só as de seq 2 e 3, em ordem.
   - Teste na Task 6.
5. **Página preservada durante a queda:**
   - checkout com o formulário preenchido;
   - um 503 `fora_do_ar` mostra o aviso;
   - a volta (o `me` com 200) tira o aviso, e os campos continuam com os valores digitados.
   - Teste na Task 9 (Testing Library, com fetch simulado).

---

## Estrutura de arquivos

```
docs/produto/09-notificacoes-e-incidentes.md (novo), 00-introducao.md, 03-caixa-de-email.md, 08-area-do-usuario.md,
  90-guia-de-teste.md
packages/shared/src/realtime.ts (novo) + index.ts    notificação, incidente, eventos, schemas, constantes
apps/api/
  prisma/schema.prisma (+ migração 20261212000000_realtime_incidents)
  src/bugs/definitions/resilience.ts (novo), index.ts, packs.ts, active.ts, README.md
  src/users/profiles.ts                              resilience_bug_user
  src/sessions/sessions.service.ts                   seed do unstable_user + agenda no login
  src/incidents/schedule.ts, incidents.service.ts, incident.middleware.ts,
    incidents.controller.ts, incidents.module.ts      (novos)
  src/notifications/notices.ts, notifications.service.ts, realtime-hub.ts, notifications.controller.ts,
    sync-after-mutation.interceptor.ts, emails.ts, notifications.module.ts   (novos)
  src/commerce/checkout.service.ts                   INC_RETRY_DUPLICA_PEDIDO, INC_PEDIDO_FANTASMA
  src/subscription/subscription.service.ts           catchUp espera durante incidente
  src/app.module.ts                                  módulos + middleware
  apps/api/openapi.json
apps/web/
  nginx.conf                                         502 de upstream → return 444
  src/api/client.ts, errors.ts                       NetworkError, evento gb:indisponivel
  src/presentation/ids.ts                            4 ids novos
  src/realtime/api.ts, NotificationsProvider.tsx, useEventStream.ts, Bell.tsx, Toaster.tsx (novos)
  src/incidents/IncidentOverlay.tsx, MaintenanceBanner.tsx, SlowHint.tsx, useSlowHint.ts (novos)
  src/layout/AppLayout.tsx, Header.tsx, src/main.tsx (QueryClient), src/i18n/pt-BR.ts
  src/pages/CheckoutPage.tsx, SubscriptionPage.tsx (e onde está o renovar do aluguel)
```

---

### Task 1: Product docs and shared contracts

**Files:**
- Create: `docs/produto/09-notificacoes-e-incidentes.md`, `packages/shared/src/realtime.ts`, `packages/shared/src/realtime.test.ts` (ou onde ficam os testes do shared)
- Modify: `docs/produto/00-introducao.md`, `03-caixa-de-email.md`, `08-area-do-usuario.md`, `90-guia-de-teste.md`, `packages/shared/src/index.ts`

**Interfaces:**
- Produces (em `@gamebug/shared`):
  - `INCIDENT_TYPES = ["fora_do_ar","pagamento_fora","manutencao","lentidao","queda_conexao"] as const`, `type IncidentType`;
  - `incidentCreateSchema`: zod, `.strict()`, com os limites e padrões da seção 5.4. Campo que não vale para o tipo → issue no campo. Saída: `{ tipo, segundos, aviso_segundos: number|null, atraso_ms: number|null }`;
  - `type Incident = { id, tipo, origem: "comando"|"surpresa", aviso_em: string|null, inicio: string, fim: string, atraso_ms: number|null, status: "agendado"|"avisado"|"em_andamento"|"encerrado" }`;
  - `type IncidentState = { atual: Incident|null, proximos: Incident[] }`;
  - `type IncidentEvent = Omit<Incident, "id"|"origem"|"atraso_ms">`;
  - `NOTIFICATION_TYPES` (os 9 da seção 5.1), `type NotificationType`;
  - `type AppNotification = { id, tipo, titulo, mensagem, link: string|null, criada_em: string, lida: boolean }`;
  - `type NotificationList = { itens: AppNotification[], nao_lidas: number }`;
  - `type UnavailableMotivo = "fora_do_ar"|"manutencao"|"pagamento_fora"`;
  - as 3 mensagens de 503 como constantes `MSG_FORA_DO_AR`, `MSG_MANUTENCAO`, `MSG_PAGAMENTO_FORA`.

- [ ] **Step 1: Escrever `09-notificacoes-e-incidentes.md`.** Só comportamento correto, sem a agenda de surpresas. Leva:
  - regras, mensagens e tabelas das seções 5.1 a 5.8 do spec;
  - o que a seção 12 decide;
  - critérios de aceite numerados.
- [ ] **Step 2: Atualizar os outros documentos de produto.**
  - `03`: os 3 e-mails novos.
  - `08`: as preferências agora têm efeito, com link para o 09.
  - `00`: a área nova.
  - `90`, que leva:
    - o `resilience_bug_user`;
    - a seed do `unstable_user`;
    - a tabela do ritmo das surpresas;
    - disparar, encerrar e cancelar incidentes, com exemplos `curl`;
    - fazer os avisos chegarem com o relógio (aluguel inicial de 7 dias, com 2 dias restantes: avançar 1 dia e algumas horas);
    - o aviso de que as seeds documentadas mudaram de sorteio (74 bugs).
- [ ] **Step 3: Teste que falha** em `realtime.test.ts`:
  - `incidentCreateSchema.parse({tipo:"lentidao"})` → `{tipo:"lentidao", segundos:30, aviso_segundos:null, atraso_ms:3000}`;
  - `{tipo:"manutencao"}` → `aviso_segundos: 30`;
  - `{tipo:"fora_do_ar", atraso_ms: 1000}` falha no campo `atraso_ms`;
  - `segundos: 0` e `601` falham;
  - `aviso_segundos: 301` falha;
  - campo desconhecido falha.
- [ ] **Step 4: Implementar e rodar.** Rodar `corepack pnpm --filter @gamebug/shared test` (ou o filtro do pacote). Esperado: PASS.
- [ ] **Step 5: Commit** `docs: área de notificações e incidentes` e `feat(shared): contratos de tempo real e incidentes`.

### Task 2: Schema, bug catalog and resilience_bug_user

**Files:**
- Modify: `apps/api/prisma/schema.prisma`, `src/bugs/definitions/index.ts`, `src/bugs/packs.ts`, `src/bugs/active.ts`, `src/bugs/README.md`, `src/users/profiles.ts`, `docs/produto/90-guia-de-teste.md` (tabela de usuários)
- Create: `prisma/migrations/20261212000000_realtime_incidents/migration.sql`, `src/bugs/definitions/resilience.ts`
- Test: os testes existentes de catálogo, pacotes e perfis em `apps/api/test/bugs` e `test/users`, ajustados

**Interfaces:**
- Produces:
  - `model SessionNotification` (`session_notifications`):
    - `id uuid`, `sessionId`, `seq Int`, `chave String`, `tipo String`, `titulo String`, `mensagem String`, `link String?`;
    - `criadaEm timestamptz(3)`, `lidaEm timestamptz(3)?`;
    - `@@unique([sessionId, chave])`, `@@unique([sessionId, seq])`.
  - `model SessionIncident` (`session_incidents`):
    - `id uuid`, `sessionId`, `tipo String`, `origem String`;
    - `avisoEm DateTime?`, `inicio DateTime`, `fim DateTime`, `atrasoMs Int?`, `encerradoEm DateTime?`;
    - `avisoPublicado Boolean @default(false)`, `inicioPublicado Boolean @default(false)`, `fimPublicado Boolean @default(false)`;
    - `posQuedaAplicado Boolean @default(false)`, `chaveCortada String?`, `createdAt`;
    - `@@index([sessionId, inicio])`.
  - Ambos com `onDelete: Cascade` para a sessão.
  - `TestSession.notificationSeq Int @default(0) @map("notification_seq")`.
  - `BugCode` com os 12 códigos.
  - `PACKS.resilience`.
  - `PROFILES.resilience_bug_user = profile("resilience_bug_user","fixed","resilience")`.

- [ ] **Step 1: Ajustar os testes existentes para falhar.**
  - Total sorteável **74**.
  - O pacote `resilience` tem os 12.
  - O `resilience_bug_user` é `fixed`.
  - Os 4 de frontend têm os `presentationId` das Restrições globais.
  - As áreas são `incidentes` e `notificacoes`.
- [ ] **Step 2: Definir os 12 em `resilience.ts`.** Campos `description` e `symptom` exatamente como a tabela da seção 8 do spec, todos com `scope: "sessao"`. Registrar no índice, no `BugCode`, em `PACKS` e no perfil novo.
- [ ] **Step 3: Gerar a migração offline** (`prisma migrate diff --from-migrations ... --to-schema-datamodel ... --script`, como nas etapas anteriores). Depois, `prisma generate`.
- [ ] **Step 4: Atualizar o gabarito no `README.md`** do módulo de bugs. Uma linha por bug na tabela, mais uma seção "Como reproduzir os bugs de resiliência (`resilience_bug_user`)", com o passo a passo de cada um (API e tela).
- [ ] **Step 5: Rodar os testes de bugs e usuários.** Esperado: PASS.

  ```
  corepack pnpm --filter api test -- test/bugs test/users test/schema.spec.ts
  ```
- [ ] **Step 6: Commit** `feat(bugs): catálogo de resiliência e resilience_bug_user`.

### Task 3: Incident state, surprise schedule and test-tool routes

**Files:**
- Create: `src/incidents/schedule.ts`, `incidents.service.ts`, `incidents.controller.ts`, `incidents.module.ts`
- Modify: `src/sessions/sessions.service.ts`, `src/auth/auth.controller.ts` (descrição da seed), `src/app.module.ts`
- Test: `test/incidents/schedule.spec.ts`, `test/incidents/incidents.e2e.spec.ts`

**Interfaces:**
- Produces:
  - `surpriseSchedule(seed: string, perfil: "unstable"|"chaos", loginAt: Date, horizonteMs = 7_200_000): Array<{ tipo: IncidentType; avisoEm: Date|null; inicio: Date; fim: Date; atrasoMs: number|null }>`.
    - Sorteios por `roll(seed, "incidente:<i>:<campo>", 0)`, com valores inteiros em segundos e ms dentro das faixas.
    - **Manutenção:** `avisoEm` = o instante sorteado, `inicio = avisoEm + 15 s`, `fim = inicio + duração`.
    - **Os outros tipos:** `inicio` = o instante sorteado.
    - O próximo intervalo conta a partir do `fim`. Para quando `inicio` passa do horizonte.
  - `IncidentsService` (hora sempre por `realNow()`):
    - `status(row, agora): Incident["status"]`:
      - `encerrado` se `encerradoEm` ou `agora >= fim`;
      - `em_andamento` se `agora >= inicio`;
      - `avisado` se `avisoEm` e `agora >= avisoEm`;
      - senão `agendado`;
    - `current(sessionId): Promise<SessionIncident|null>`: o não encerrado cujo `(avisoEm ?? inicio) <= agora < fim`;
    - `state(sessionId): Promise<IncidentState>`;
    - `create(sessionId, input): Promise<Incident>`. 409 se `current` existe. O comando começa agora: manutenção com `avisoEm = agora` e `inicio = agora + aviso_segundos`;
    - `end(sessionId): Promise<void>`: grava `encerradoEm = agora` e `fim = min(fim, agora)` no atual;
    - `cancelSurprises(sessionId): Promise<void>`: apaga as surpresas com `(avisoEm ?? inicio) > agora`;
    - `chargesHeld(sessionId): Promise<boolean>`: `current` é `pagamento_fora`, `fora_do_ar` ou `manutencao` em andamento;
    - `toDto(row, agora): Incident`.
  - Rotas em `@Controller("test")`, tag "Ferramentas de teste", com `CurrentSessionGuard`:
    - `POST incident` → 201;
    - `GET incident`;
    - `DELETE incident` → 204;
    - `DELETE incident/surpresas` → 204.
- **Regras:**
  - **Surpresa contra comando:** a surpresa cuja hora chega com um comando em andamento é ignorada. `current` escolhe o de `origem: "comando"` quando houver dois, e a surpresa sobreposta é marcada `encerradoEm` quando for lida.
  - **Login:** `SessionsService.create` trata `kind === "incident"` como o chaos quanto à seed (valida, gera se faltar), mas sem bugs. Para `incident` e `chaos`, grava a agenda com `createMany` na mesma criação da sessão, com `origem: "surpresa"`. O `/api/auth/me` já devolve `session.seed`. A descrição do login no Swagger passa a dizer "só vale para o `chaos_user` e o `unstable_user`".

- [ ] **Step 1: Testes que falham em `schedule.spec.ts`.**
  - **Mesma seed:** a mesma seed e o mesmo `loginAt` dão o mesmo resultado.
  - **Seeds diferentes:** dão resultados diferentes.
  - **`unstable`:** a 1ª começa (ou avisa) entre +60 s e +120 s, intervalos de 120–240 s, durações de 10–30 s.
  - **`chaos`:** a 1ª entre +180 s e +300 s, intervalos de 300–480 s.
  - **Manutenção:** `inicio - avisoEm` = 15 s.
  - **Lentidão:** `atrasoMs` entre 2000 e 5000.
  - **Horizonte:** nada começa depois de 2 h.
  - **Tipos:** 200 seeds cobrem os 5 tipos.
- [ ] **Step 2: Implementar `schedule.ts`.** Rodar o spec. Esperado: PASS.
- [ ] **Step 3: Testes e2e que falham em `incidents.e2e.spec.ts`.**
  - **Agenda no login:**
    - o `qa_user` não tem `proximos`;
    - o `unstable_user` com `seed: "inc-01"` tem `proximos` não vazio;
    - dois logins com a mesma seed dão os mesmos tipos e os mesmos deslocamentos em relação ao login (tolerância de 2 s);
    - `me.seed === "inc-01"`;
    - o `resilience_bug_user` não tem `proximos`.
  - **Disparar:**
    - `POST {tipo:"fora_do_ar", segundos:5}` → 201 com `status: "em_andamento"`, `origem: "comando"`;
    - um segundo `POST` → 409 com a mensagem;
    - `DELETE` → 204, e o `GET` mostra `atual: null`;
    - o `DELETE` sem incidente também dá 204.
  - **Manutenção:** `POST {tipo:"manutencao", aviso_segundos:10}` → `status: "avisado"`, com `aviso_em` e `inicio` 10 s depois.
  - **Validação e login:** corpo inválido → 422; sem login → 401.
  - **Cancelar surpresas:** `DELETE incident/surpresas` deixa `proximos: []`.
- [ ] **Step 4: Implementar.** O service, o controller com o Swagger completo (exemplos, 201/204/401/409/422) e o login. Rodar o spec. Esperado: PASS.
- [ ] **Step 5: Commit** `feat(api): incidentes sob comando e agenda de surpresas`.

### Task 4: Incident effects (middleware), nginx 444 and incident bugs

**Files:**
- Create: `src/incidents/incident.middleware.ts`
- Modify:
  - `src/incidents/incidents.module.ts`, `src/app.module.ts` (`configure(consumer)` → `forRoutes("*")`);
  - `src/commerce/checkout.service.ts` (ou o controller);
  - `src/subscription/subscription.service.ts`;
  - `apps/web/nginx.conf`.
- Test: `test/incidents/effects.e2e.spec.ts`, `test/incidents/incident-bugs.e2e.spec.ts`, teste de assinatura existente ajustado

**Interfaces:**
- Consumes:
  - `IncidentsService` (Task 3);
  - `AccessTokenService.verify` e `accessTokenFrom` (`src/auth`);
  - o token `SLEEP` (`common/sleep.ts`);
  - `MSG_*` (Task 1).
- Produces:
  - `IncidentMiddleware`;
  - `req.incidente?: { pagamentoFora: true }`, usado pelo checkout no `INC_PEDIDO_FANTASMA`.

**Como a sessão é identificada:**
- Pelo access token, com a assinatura válida, **mesmo vencido**: verificar com `jose` ignorando o `exp`, ou com um método novo `verifyIgnoringExpiry` no `AccessTokenService`.
- Em `/api/auth/refresh`, também pelo cookie de renovação (sessão do refresh token no banco).
- Sem sessão identificável, ou com a sessão revogada → passa direto.

**Efeitos, em ordem** (ver a tabela da seção 5.3 do spec):
1. **Rota isenta** → `next()`.
2. **`fora_do_ar` ou `manutencao` em andamento** → 503 com `motivo` e `Retry-After`.
   - ⚠️ Com `INC_STATUS_500` e `fora_do_ar`: 500 "Erro interno.", sem `Retry-After` e sem `motivo`.
3. **`pagamento_fora`** e a rota é de pagamento (método + padrão de caminho):
   - → 503 `pagamento_fora`;
   - ⚠️ com `INC_PEDIDO_FANTASMA`, `POST /api/checkout` não leva o 503 aqui: o middleware põe `req.incidente`, e o checkout grava um pedido `recusado` com os itens do carrinho (carrinho intacto, sem biblioteca, sem cupom consumido) e lança o mesmo 503.
4. **`lentidao` em andamento** → `await sleep(atrasoMs)`, depois `next()`.
   - ⚠️ Com `INC_LENTIDAO_SEM_FIM`: também até 60 s depois do `fim`.
5. **`queda_conexao` em andamento e método mutável** → um `updateMany` atômico grava `encerradoEm = agora` e `chaveCortada = header Idempotency-Key ?? null`, só se `encerradoEm` é null (quem ganha, corta).
   - Depois, `next()` com `res.writeHead`, `res.write` e `res.end` trocados para não escrever. O `end` faz `req.socket.destroy()`.
6. **Depois de um `fora_do_ar` ou `manutencao` encerrado com `posQuedaAplicado = false`:** grava `true` sempre.
   - ⚠️ Com `INC_CARRINHO_PERDIDO`: antes disso, apaga os `cartItem` da sessão e zera o `cartCoupon`.

**Outras regras:**
- **`INC_RETRY_DUPLICA_PEDIDO`** (checkout): se a chave recebida é a `chaveCortada` de um incidente `queda_conexao` da sessão e o bug está ligado, cria um pedido novo e ignora o existente. O pedido novo é gravado com `idempotencyKey: null`, por causa do `@@unique`.
- **Cobranças esperam:** `SubscriptionService.catchUp` devolve a linha sem processar nada quando `incidents.chargesHeld(session.id)`.
- **nginx:** em `location /api/`, `error_page 502 = @queda;`, e `location @queda { return 444; }`.

- [ ] **Step 1: Testes que falham em `effects.e2e.spec.ts`** (com `SLEEP` substituído por um registrador).
  - **`fora_do_ar`:**
    - `GET /api/cart` → 503, `motivo: "fora_do_ar"`, `Retry-After` entre 1 e 5, `title: "Serviço indisponível"`;
    - `GET /api/test/clock` → 200;
    - `/api/health` → 200;
    - outra sessão do `qa_user` → 200;
    - visitante em `/api/games` → 200;
    - `POST /api/auth/refresh` → 503, e depois do `DELETE` o refresh dá 200 (a sessão não caiu).
  - **`manutencao` com `aviso_segundos: 0`:** 503 `motivo: "manutencao"`.
  - **`pagamento_fora`:**
    - as 7 rotas → 503 `pagamento_fora`;
    - `GET /api/cart`, `POST /api/cart/items` → normais;
    - `POST /api/checkout` com carrinho cheio → 503, o carrinho igual e nenhum pedido novo.
  - **`lentidao` com `atraso_ms: 1200`:** o registrador vê 1200 numa rota comum, e nada em `/api/test/clock`.
  - **`queda_conexao`:**
    - `POST /api/cart/items` → o supertest rejeita com `ECONNRESET`/`socket hang up`, mas o item está no carrinho;
    - um segundo `POST` → normal (o incidente acabou);
    - checkout com a chave `k1` cortado; repetir com `k1` → 200 e o mesmo pedido; `/api/orders` com um só pedido novo.
  - **Assinatura:** `qa_user` assina com teste grátis; disparar `pagamento_fora`; avançar o relógio até depois do fim do teste; `GET /api/subscription` continua `teste` e sem cobrança nova; `DELETE` no incidente → `GET` mostra a cobrança da renovação.
- [ ] **Step 2: Implementar o middleware, os ganchos e o nginx.** Rodar o spec. Esperado: PASS.
- [ ] **Step 3: Testes que falham em `incident-bugs.e2e.spec.ts`.** Cada bug com o `resilience_bug_user` (ligado), e o mesmo roteiro com o `qa_user` e com o `resilience_bug_user` em `BUGS_ENABLED=false` (desligado):
  - **`INC_STATUS_500`:** 500 sem `Retry-After`.
  - **`INC_PEDIDO_FANTASMA`:** 503, mais um pedido `recusado` em `/api/orders`, e o carrinho igual.
  - **`INC_LENTIDAO_SEM_FIM`:** depois do `DELETE` da lentidão, a próxima requisição ainda dorme `atrasoMs`.
  - **`INC_CARRINHO_PERDIDO`:** carrinho com 2 itens, `fora_do_ar`, `DELETE`, depois `GET /api/cart` → vazio. Desligado → 2 itens.
  - **`INC_RETRY_DUPLICA_PEDIDO`:** o roteiro do Foco 2, com 2 pedidos pagos.
- [ ] **Step 4: Implementar os desvios** com os comentários `⚠️`. Rodar os dois specs e o teste de assinatura. Esperado: PASS.
- [ ] **Step 5: Commit** `feat(api): efeitos dos incidentes por sessão` e `feat(api): bugs de resiliência dos incidentes`.

### Task 5: Notices and notifications API

**Files:**
- Create: `src/notifications/notices.ts`, `notifications.service.ts`, `emails.ts`, `notifications.controller.ts` (só as rotas JSON nesta task), `notifications.module.ts`
- Modify: `src/app.module.ts`
- Test: `test/notifications/notices.spec.ts`, `test/notifications/notifications.e2e.spec.ts`

**Interfaces:**
- Consumes:
  - `ProfileState.values`;
  - os dados de aluguel, assinatura, cobranças, pedidos e lista de desejos, com a promoção (achar o cálculo do fim da promoção com `rg promoDias`, e reutilizar);
  - `IncidentsService`;
  - `InboxService.send`;
  - `brl`, `formatDayBr`.
- Produces:
  - `dueNotices(input: NoticeInput, agora: Date, opts: { atrasado: boolean; ignoraPreferencia: boolean }): NoticeDraft[]`, puro.
    - `NoticeInput = { avisos: boolean; rentals: {id, jogo, venceEm: Date, ativo: boolean}[]; trial: {id, plano, fimTeste: Date, primeiraCobranca: string, valor: number}|null; charges: {id, tipo, plano, valor, status}[]; paidOrders: {id, numero}[]; promos: {gameId, slug, jogo, preco, fim: Date}[] }`.
    - `NoticeDraft = { chave, tipo, titulo, mensagem, link }`.
    - **Chaves:**
      - `pedido:<id>`;
      - `cobranca:<id>`;
      - `aluguel_vencendo:<id>:<venceEm ISO>`;
      - `aluguel_vencido:<id>:<venceEm ISO>`;
      - `teste:<id>`;
      - `promo:<gameId>:<fim ISO>`.
  - `NotificationsService`:
    - `sync(session): Promise<AppNotification[]>`, que devolve as criadas agora;
    - `list(session): Promise<NotificationList>`, com `sync` antes;
    - `markRead(session, id)`;
    - `markAllRead(session)`;
    - `since(session, seq): Promise<Array<AppNotification & {seq:number}>>`;
    - `onCreated(cb)` / hub: a Task 6 liga o publish.
  - Rotas, tag "Notificações":
    - `GET /api/notifications`;
    - `POST /api/notifications/read-all` (declarar **antes** do `:id`);
    - `POST /api/notifications/:id/read`.
  - Handler de reset `"notificacoes"`, que apaga as notificações da sessão e zera o `notificationSeq`.
  - O `POST /api/test/clock/advance` chama `notifications.sync` depois de avançar (pela Task 6, no interceptor, já cobre; garantir que cobre as rotas `/api/test`).

**Regras de `dueNotices`:**
- **Aluguéis ativos:**
  - `agora >= venceEm` → `aluguel_vencido`;
  - senão, se `venceEm - agora <= 24 h` → `aluguel_vencendo`.
- **Teste grátis:** com `fimTeste - 24 h <= agora < fimTeste` → `teste_terminando`.
- **Cobranças:** cada uma → `cobranca_aprovada` ou `cobranca_recusada`. Na mensagem, a descrição vem por `tipo`, como no histórico da Etapa 6: "Assinatura", "Renovação", "Upgrade" ou "Pagamento da pendência".
- **Pedidos pagos:** cada um → `pedido_confirmado`. Os pedidos do estado inicial (os de `GB-0001` a `GB-0003` dos usuários de teste) **não** entram: o service os filtra por `createdAt < session.commerceInitAt`, que é o caso dos pedidos com data retroativa, ou por um critério equivalente que o teste fixa.
- **Promoções da lista:** com `fim - 24 h <= agora < fim` → `promocao_terminando`.
- **`avisos` false:** tira os avisos de aluguel, teste e cobrança.
  - ⚠️ `ignoraPreferencia` (`NTF_IGNORA_PREFERENCIA`) não tira.
- ⚠️ `atrasado` (`NTF_AVISO_ATRASADO`): o `aluguel_vencendo` só sai quando `agora >= venceEm`, junto com o vencido.

**Regras de `sync`:**
- Não faz nada se `incidents.current` é `fora_do_ar`, ou `manutencao` em andamento.
- Transições de incidente: grava `manutencao_programada` (chave `manutencao:<id>:aviso`) quando o status passa a `avisado`, e `manutencao_concluida` (`manutencao:<id>:fim`) quando uma manutenção acaba.
  - Os textos estão na seção 5.1, com N = os segundos até o `inicio`, arredondados para cima.
  - Os eventos `incidente` em si são da Task 6.
- **Gravação:** numa transação com `SELECT ... FOR UPDATE` da sessão. Para cada rascunho cuja chave ainda não existe, incrementa `notificationSeq` e insere com `criadaEm = now(session)`.
- **E-mails** (`emails.ts`, textos da seção 5.6), só para sessões com `accountId` e com o e-mail da conta:
  - `aluguel_vencendo` e `teste_terminando`, se `avisos`;
  - `promocao_terminando`, se `ofertasEmail`.

**Outras regras:**
- **`markRead`:** id não UUID ou de outra sessão → 404.
  - ⚠️ Com `NTF_LIDA_NAO_PERSISTE`: 204 sem gravar.
- **Ordem:** `criadaEm desc`, depois `seq desc`. `nao_lidas` conta todas as não lidas, não só as 50.

- [ ] **Step 1: Testes que falham em `notices.spec.ts`.** Um caso por regra acima, inclusive:
  - **Avanço grande:** `agora` além do vencimento → só o vencido.
  - **24 h exatas:** `venceEm - agora` = 24 h exatas → vencendo.
  - **Preferência:** `avisos: false` tira os 5 tipos.
  - **`atrasado` e `ignoraPreferencia`:** cada opção muda só o que diz.
  - **Textos:** os títulos e as mensagens exatos de dois casos (aluguel com "DD/MM/AAAA às HH:MM" e cobrança com `R$ 39,90` ou o valor do plano).
- [ ] **Step 2: Implementar `notices.ts`.** Rodar o spec. Esperado: PASS.
- [ ] **Step 3: Testes e2e que falham em `notifications.e2e.spec.ts`.**
  - **Estado inicial:** o `qa_user` recém-logado → `GET` com `itens: []` e `nao_lidas: 0`. Os pedidos iniciais não geram aviso.
  - **Pagar:** pagar um pedido com cartão aprovado → `pedido_confirmado` com `link: /pedidos/<id>`.
  - **Aluguel com o relógio:** com o aluguel inicial de 7 dias, avançar o relógio para dentro das 24 h → `aluguel_vencendo` com a data e a hora certas.
  - **O roteiro do Foco 3.**
  - **Marcar como lida:**
    - `read` → a notificação fica `lida: true` e `nao_lidas` cai;
    - `read-all` → `nao_lidas: 0`;
    - id de outra sessão → 404;
    - `"abc"` → 404.
  - **Preferência:** "Avisos" desligada pelo `PATCH /api/profile` → avançar não gera aviso de aluguel.
  - **E-mails da conta:** conta do cadastro com aluguel e o avanço → e-mail "Seu aluguel de <jogo> vence amanhã" na caixa. Com "Ofertas" ligada e um jogo em promoção na lista, perto do fim → e-mail da promoção.
  - **Reset:** apaga as notificações e permite que os avisos voltem.
  - **Isolamento:** sem login → 401.
  - **Bugs:** os 3 bugs de API ligados (`resilience_bug_user`) e desligados.
- [ ] **Step 4: Implementar.** O service, o controller com o Swagger completo, o módulo e o reset. Rodar o spec. Esperado: PASS.
- [ ] **Step 5: Commit** `feat(api): notificações e avisos do produto`.

### Task 6: Realtime hub, SSE stream and sync after mutations

**Files:**
- Create: `src/notifications/realtime-hub.ts`, `src/notifications/sync-after-mutation.interceptor.ts`
- Modify: `src/notifications/notifications.controller.ts`, `notifications.service.ts`, `notifications.module.ts`, `src/app.module.ts` (interceptor global, `APP_INTERCEPTOR`)
- Test: `test/notifications/stream.e2e.spec.ts`

**Interfaces:**
- Produces:
  - `RealtimeHub`:
    - `subscribe(sessionId, fn: (e: HubEvent) => void): () => void`;
    - `publish(sessionId, e: HubEvent)`;
    - `HubEvent = { tipo: "notificacao"; seq: number; dados: AppNotification } | { tipo: "incidente"; dados: IncidentEvent }`.
  - `NotificationsService.sync` publica cada notificação criada, e publica os eventos `incidente` nas transições:
    - `avisado` (manutenção);
    - `em_andamento`, quando o status chega nele;
    - `encerrado`.
  - As flags `avisoPublicado`, `inicioPublicado` e `fimPublicado` garantem uma vez só por incidente.
  - `GET /api/notifications/stream`, com `CurrentSessionGuard` e resposta crua Express:
    - cabeçalhos `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`, `X-Accel-Buffering: no`;
    - formato de cada evento: `id: <seq>\nevent: notificacao\ndata: <json>\n\n` e `event: incidente\ndata: <json>\n\n` (sem `id`);
    - com `Last-Event-ID` (cabeçalho, ou `?ultimo=` como alternativa para testes), começa enviando `since(seq)`;
    - **a cada 5 s:**
      - `sync(session)`;
      - reler a sessão por `sessions.findAlive` + `checkDeadlines` (sem `markActivity`): se morreu, `res.end()`;
      - se `incidents.current` é `fora_do_ar`/`manutencao` em andamento: manda o `incidente` e encerra;
    - **a cada 15 s:** `: ping\n\n`;
    - limpa os timers e a inscrição no `close`.
    - Intervalos injetáveis (token `REALTIME_TIMINGS = { tickMs: 5000, pingMs: 15000 }`) para o teste usar 50 ms.
  - `SyncAfterMutationInterceptor`: depois de uma resposta 2xx de `POST`, `PUT`, `PATCH` ou `DELETE` com `req.session`, roda `void notifications.sync(session).catch(log)`. Lê a sessão de novo antes (o relógio pode ter avançado).
- **Swagger:** o canal documentado com `@ApiProduces("text/event-stream")` e um exemplo de texto com os dois eventos.

- [ ] **Step 1: Testes que falham em `stream.e2e.spec.ts`.** Servidor ouvindo numa porta (`app.listen(0)`) e leitura do corpo via `fetch` com `ReadableStream`, com `REALTIME_TIMINGS` de 50 ms.
  - **Ao vivo:** abrir o canal com o cookie e pagar um pedido → chega `event: notificacao` com `pedido_confirmado` em até 2 s.
  - **Reconexão:** o Foco 4.
  - **Manutenção:** `POST /api/test/incident {tipo:"manutencao", aviso_segundos:1, segundos:1}` → chegam, em ordem:
    - `incidente` `avisado`;
    - a notificação `manutencao_programada`;
    - o `incidente` `em_andamento`, e o canal fecha.
  - **Reabrir:** depois do fim, reabrir o canal → chega a `manutencao_concluida`, via `since`/`sync`.
  - **Logout:** fecha o canal em até 1 tick.
  - **Sem login e fora do ar:** sem login → 401. Com `fora_do_ar` → 503.
- [ ] **Step 2: Implementar.** Rodar o spec. Esperado: PASS.
- [ ] **Step 3: Rodar a suíte inteira da API.** Esperado: tudo PASS. Ajustar os testes antigos só se a mudança for prevista pelo spec (ex.: as contagens de bugs).

  ```
  corepack pnpm --filter api test
  ```
- [ ] **Step 4: Commit** `feat(api): canal de notificações em tempo real`.

### Task 7: OpenAPI snapshot and leak checks

**Files:**
- Modify: `apps/api/openapi.json`, `test/no-leak.e2e.spec.ts` (e o de meta do OpenAPI, se tiver uma lista de tags e rotas)

- [ ] **Step 1: Estender o `no-leak`.** Nenhum código `INC_`/`NTF_` nem sintoma aparece nas respostas de:
  - `/api/notifications`;
  - `/api/test/incident`;
  - o canal;
  - os 503/500 do `resilience_bug_user`.
- [ ] **Step 2: Exportar e conferir o OpenAPI.** Esperado: o check passa e o diff só mostra as rotas novas, o 503 nas 7 rotas de pagamento e a descrição do login.

  ```
  corepack pnpm --filter api openapi:export && corepack pnpm --filter api openapi:check
  ```
- [ ] **Step 3: Rodar a suíte da API, o lint e os tipos.** Esperado: PASS.

  ```
  corepack pnpm --filter api test && corepack pnpm lint && corepack pnpm typecheck
  ```
- [ ] **Step 4: Commit** `chore(api): openapi da Etapa 7`.

### Task 8: Web notifications: client errors, provider, bell and toaster

**Files:**
- Create: `src/realtime/api.ts`, `useEventStream.ts`, `NotificationsProvider.tsx`, `Bell.tsx`, `Toaster.tsx` (+ testes `.test.tsx`)
- Modify:
  - `src/api/client.ts`, `src/api/errors.ts`, `src/presentation/ids.ts`, `src/i18n/pt-BR.ts`;
  - `src/layout/Header.tsx`, `src/layout/AppLayout.tsx`;
  - `src/main.tsx` (`QueryClient` com `mutationCache.onError`).

**Interfaces:**
- Produces:
  - `class NetworkError extends Error`: sem resposta (`TypeError` do `fetch`) ou status 502. O `apiFetch` lança este erro nesses casos, sem tentar renovar o token.
  - `UNAVAILABLE_EVENT = "gb:indisponivel"`: num 503 com `motivo` `fora_do_ar` ou `manutencao`, o `apiFetch` dispara `CustomEvent<{ motivo; detail; retryAfter: number }>` e lança o `ApiError` normal. Num 503, o cliente não tenta renovar nem dispara o de sessão expirada.
  - `useToasts(): { toast(t: { titulo: string; mensagem?: string; urgente?: boolean }): void }`:
    - `Toaster` no `AppLayout`;
    - região `aria-live="polite"`, com uma segunda região `assertive` para `urgente`;
    - 6 s, máximo 3, botão "Fechar".
  - `NotificationsProvider` (dentro do `AuthProvider`; só ativo com login):
    - `useQuery(["notificacoes"])` → `GET /api/notifications`;
    - `useEventStream`: um `EventSource("/api/notifications/stream")` aberto com login e fechado no logout;
    - na `notificacao` ao vivo: põe no cache e chama `toast`, com `urgente` para `manutencao_programada`. Guarda os ids já mostrados, para não repetir;
    - no `open` de uma **re**conexão: relista;
    - no `incidente`: publica para a Task 9 por `useIncidentEvents()` (contexto com o último `IncidentEvent`);
    - expõe `marcarLida(id)` e `marcarTodas()`.
  - `Bell`, no `UserArea` do `Header` (desktop e menu do celular):
    - botão `aria-label="Notificações"`, `data-testid="header-notificacoes"`, `aria-expanded`;
    - contador `notificacoes-contador`, com o texto acessível "N não lidas" (`sr-only`) e o visível "N" ou "9+";
    - painel `notificacoes-painel` (`role="dialog"`, `aria-label="Notificações"`) com até 20 itens `notificacao-item`: título, mensagem e "há N minutos" pelo `agora` do `me` (relógio da sessão), com a classe de destaque nas não lidas;
    - "Marcar todas como lidas" (`notificacoes-marcar-todas`);
    - Esc ou clique fora fecha e devolve o foco ao botão.
  - **Reler depois de erro de rede:** `mutationCache.onError`: num `NetworkError`, `queryClient.invalidateQueries()`.
- **Bugs:**
  - ⚠️ `REPLAY_ALL` (`NTF_TOAST_REPETIDO`): no `open` de cada reconexão, mostra como toast todas as não lidas da listagem.
  - ⚠️ `LIVE_OFF` (`NTF_SEM_ANUNCIO`): os toasts ficam numa `div` sem `aria-live` e sem `role`, e o contador fica sem o texto `sr-only`.

- [ ] **Step 1: Testes que falham.** Com `EventSource` falso no `test/setup.ts`, e `fetch` simulado como nos testes atuais:
  - **`client.test.ts`:**
    - `fetch` rejeitado → `NetworkError`;
    - 502 → `NetworkError`;
    - 503 com `motivo: "fora_do_ar"` → dispara `gb:indisponivel` com `retryAfter`, lança `ApiError`, e não chama `/auth/refresh`.
  - **`Toaster.test.tsx`:**
    - some em 6 s (timers falsos);
    - o 4º tira o mais antigo;
    - "Fechar";
    - o texto fica dentro de `[aria-live="polite"]`.
  - **`Bell.test.tsx`:**
    - o contador mostra "3" e "9+";
    - clicar num item chama `read` e navega para o `link`;
    - "Marcar todas" zera o contador;
    - o painel vazio mostra o texto do spec;
    - Esc devolve o foco.
  - **`NotificationsProvider.test.tsx`:**
    - um evento ao vivo vira toast;
    - a reconexão não repete toast e relista;
    - com `REPLAY_ALL` ligado (padrão dos testes de `useVariant`), a reconexão repete as não lidas;
    - com `LIVE_OFF` ligado, nenhum `aria-live`.
- [ ] **Step 2: Implementar.** Rodar os testes do web. Esperado: PASS.

  ```
  corepack pnpm --filter web test
  ```
- [ ] **Step 3: Commit** `feat(web): sino, toasts e canal de notificações`.

### Task 9: Web incident handling: overlay, maintenance banner, payment and connection errors, slow hint

**Files:**
- Create: `src/incidents/IncidentOverlay.tsx`, `MaintenanceBanner.tsx`, `SlowHint.tsx`, `useSlowHint.ts` (+ testes)
- Modify:
  - `src/layout/AppLayout.tsx`;
  - `src/pages/CheckoutPage.tsx`, `src/pages/SubscriptionPage.tsx` (e os componentes da assinatura que pagam);
  - o componente que renova o aluguel (`rg renew apps/web/src`);
  - `src/i18n/pt-BR.ts`, `src/presentation/ids.ts`.

**Interfaces:**
- Consumes: `UNAVAILABLE_EVENT`, `NetworkError`, `useToasts`, `useIncidentEvents` (Task 8).
- Produces:
  - **`IncidentOverlay`**, que envolve o `<Outlet/>` no `AppLayout`:
    - ouve `gb:indisponivel` e mostra o aviso de página inteira com `role="alert"`, o título por `motivo`, o `detail`, "Tentaremos de novo em N s" (contagem regressiva) e o botão "Tentar de novo", que recebe o foco;
    - o `main`, o `Header` e o `Footer` ficam com `inert`;
    - **nova tentativa:** um `fetch("/api/auth/me", { credentials: "include" })` cru, em `clamp(retryAfter, 2, 10)` segundos, repetido. 200 ou 401 = voltou: esconde, `queryClient.invalidateQueries()`, toast "Conexão restabelecida.". 503 = recomeça a contagem pelo novo `Retry-After`.
    - ⚠️ `VIEW_DROP` (`INC_TELA_BRANCA`): ao receber o evento, não renderiza o `Outlet` nem o aviso (`main` vazio) até recarregar.
    - ⚠️ `RETRY_MANUAL` (`INC_SEM_RECUPERACAO`): sem nova tentativa automática nem contagem, e "Tentar de novo" não faz nada.
  - **`MaintenanceBanner`:** com o último `IncidentEvent` em `avisado`, uma faixa fixa no topo com "Manutenção em N s" (contando até o `inicio`). Some no `em_andamento` ou no `encerrado`.
  - **`useSlowHint(ativo: boolean, ms = 5000): boolean` e `<SlowHint ativo />`:** depois de 5 s ativo, mostra "Isso está demorando mais que o normal." (`role="status"`). Usado embaixo de: "Pagar", "Aplicar" do cupom, "Adicionar ao carrinho" do detalhe, as ações da assinatura que pagam e "Renovar".
  - **Pagamento fora:** nas telas que pagam, um `ApiError` 503 com `motivo: "pagamento_fora"` mostra o `detail` num alerta (`role="alert"`) perto do botão, mais "Tentar de novo", que repete a ação. O checkout mantém a mesma chave em 5xx (regra que já existe).
  - **Conexão:** um `NetworkError` em qualquer tela de ação mostra o texto de conexão do spec, com "Tentar de novo". No checkout, a mesma chave (já existe). Nas outras, o `mutationCache` da Task 8 relê os dados.

- [ ] **Step 1: Testes que falham.**
  - **`IncidentOverlay.test.tsx`:**
    - o evento mostra o aviso com o título certo e `role="alert"`;
    - o filho continua montado, com o valor digitado num `input` preservado (Foco 5);
    - com timers falsos, a tentativa acontece em `clamp(retryAfter)`;
    - o `me` com 200 esconde e mostra o toast;
    - 503 de novo mantém o aviso;
    - `VIEW_DROP` → o filho desmonta e não há `role="alert"`;
    - `RETRY_MANUAL` → nenhum `fetch` depois de 30 s falsos.
  - **`MaintenanceBanner.test.tsx`:** `avisado` mostra a contagem; `em_andamento` esconde.
  - **`useSlowHint.test.ts`:** falso aos 4,9 s, verdadeiro aos 5 s, falso ao desativar.
  - **`CheckoutPage.test.tsx`:**
    - 503 `pagamento_fora` → alerta com o `detail`, os campos preenchidos e "Tentar de novo" que reenvia com a mesma `Idempotency-Key`;
    - `NetworkError` → a mensagem de conexão e a mesma chave no reenvio.
- [ ] **Step 2: Implementar.** Rodar os testes do web, o lint e os tipos. Esperado: PASS.

  ```
  corepack pnpm --filter web test && corepack pnpm lint && corepack pnpm typecheck
  ```
- [ ] **Step 3: Rodar `check:bundle` e conferir o bundle.** Esperado: limpo. Nenhum código `INC_`/`NTF_` nem sintoma no bundle.

  ```
  corepack pnpm --filter web build && corepack pnpm --filter web check:bundle
  ```
- [ ] **Step 4: Commit** `feat(web): site resiliente durante incidentes`.

### Task 10: Full verification in Docker and the browser

**Files:**
- Modify: só o que a verificação mostrar quebrado, com um commit `fix:` por problema.

- [ ] **Step 1: Subir tudo do zero e rodar o smoke.** Esperado: smoke OK.

  ```
  docker compose down -v && docker compose up --build -d && ./scripts/smoke.sh
  ```
- [ ] **Step 2: Verificação no navegador (Playwright MCP, `http://127.0.0.1:8180`), desktop e 390×844.** Roteiro da seção 10 do spec:
  - **Notificações:**
    - `qa_user` paga um pedido → toast e sino com 1;
    - avançar o relógio pela API (`/api/test/clock/advance`, com o cookie da página via `fetch` no `browser_evaluate`) → aviso de aluguel ao vivo;
    - marcar uma e todas.
  - **Incidentes sob comando**, com o checkout preenchido, um de cada vez:
    - `fora_do_ar`: aviso, volta sozinho, campos intactos;
    - `manutencao` com `aviso_segundos: 10`: faixa e toast, depois o aviso, depois a volta e "Manutenção concluída";
    - `pagamento_fora`: alerta, carrinho intacto;
    - `lentidao` com `atraso_ms: 6000`: dica de lentidão;
    - `queda_conexao`: "Pagar" → erro de conexão → "Tentar de novo" → um pedido só em `/pedidos`.
  - **Surpresa:** `unstable_user` com `seed`; ler `GET /api/test/incident`; esperar a 1ª surpresa (até 2 min) e ver o site reagir.
  - **Console:** sem erros de JavaScript (`browser_console_messages`), fora os 503 de rede esperados.
- [ ] **Step 3: Conferir os bugs de frontend.** Os 4 bugs de frontend aparecem com o `resilience_bug_user`, e não aparecem com o `qa_user`.
- [ ] **Step 4: Rodar a suíte inteira.** Esperado: PASS.

  ```
  corepack pnpm test && corepack pnpm lint && corepack pnpm format:check && corepack pnpm typecheck
  ```
- [ ] **Step 5: Commit** dos ajustes, se houver.
