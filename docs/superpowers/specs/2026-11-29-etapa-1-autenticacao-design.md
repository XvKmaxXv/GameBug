# GameBug — Etapa 1: Autenticação
## Documento de design

> Complementa o design geral (`2026-11-28-site-jogos-qa-design.md`), que continua valendo. Este documento detalha só a Etapa 1 e registra as decisões tomadas com o Matheus em 2026-11-29. Onde os dois divergirem, vale este.

---

## 1. Intenção e porquê

A Etapa 1 entrega a **primeira área de produto de verdade**: entrar, sair, criar conta, confirmar o e-mail e recuperar a senha, com a caixa de e-mail simulada. O objetivo é o Matheus começar a automatizar logo uma área completa (testes de interface com Playwright e testes de API), enquanto a próxima é construída.

A autenticação é a base de todos os testes das próximas etapas (`storage_state`, token no Swagger, renovação no meio de um fluxo). Por isso ela precisa ser **impecável para o `qa_user`** e ter **bugs plantados realistas** para o novo `auth_bug_user`.

O Matheus é QA, não desenvolvedor. Ele decidiu o produto e os bugs, e deixou as escolhas técnicas com o construtor ("faz do seu jeito, eu quero ele funcionando").

## 2. Objetivos, não objetivos e anti-objetivos

**Objetivos**
- Login pela tela (cookie) e pela API (`Authorization: Bearer`), para todos os usuários pré-cadastrados e para as contas criadas pelo cadastro.
- Sessão com dois tokens: acesso curto (15 min) e renovação com rotação, inatividade (30 min) e duração máxima (2 h), **todos seguindo o relógio de teste**.
- Logout que invalida tudo no servidor.
- Cadastro com confirmação por e-mail (código de 6 dígitos e link), recuperação de senha e `GET /api/auth/me`.
- Caixa de e-mail simulada (`/inbox` e API), para o teste E2E que atravessa duas "aplicações".
- O novo usuário `auth_bug_user` e os **6 bugs de autenticação** da seção 6, cada um reproduzível e coberto por teste interno com o bug ligado e desligado.
- Documentação oficial da área em `docs/produto/` **antes** do código, e Swagger completo das rotas novas.

**Não objetivos (ficam para depois)**
- Bloqueio de conta por senhas erradas: **decidido pelo Matheus que não entra**. Ele travaria suítes paralelas que usam o `qa_user`.
- Login social, 2FA, "lembrar de mim", troca de senha logado e edição de perfil (Etapa 6).
- Painel admin (Etapa 8). Nesta etapa o gabarito só existe no banco e no código.

**Anti-objetivos (fariam a etapa fracassar mesmo funcionando)**
- O `qa_user` com qualquer desvio da documentação.
- Um bug que vaza o próprio nome pela aba Network, pelo localStorage ou por cookies.
- Suítes paralelas se atropelando, seja por e-mail, por sessão ou por conta.
- Um prazo (token, inatividade, código) que segue a hora real em vez do relógio de teste.

## 3. Restrições

- Valem todas as regras do `CLAUDE.md`: bugs isolados no módulo `apps/api/src/bugs`, nada de código de bug em rota não-admin, Problem Details em pt-BR com 422 para validação, datas pelo relógio, tudo local e nada global.
- Construído sobre a Etapa 0: `TestSession`, `SessionsService.create`, `CurrentSessionGuard` (hoje sempre 401), relógio puro (`clock.ts`), caixa de areia, motor de bugs (`BugCatalog`, `PACKS`, `draw`) e tokens opacos (`opaque.ts`).
- O `docker compose up` continua subindo tudo do zero, e o `openapi.json` continua conferido no CI.

## 4. Abordagens consideradas

**A. JWT de acesso + renovação guardada no banco (escolhida pelo construtor; o Matheus delegou).**
- O token de acesso é um JWT assinado com a `SECRET_KEY`.
- A cada requisição, o guard confere a assinatura e depois a sessão no banco: revogada, inatividade, duração máxima.
- O token de renovação é aleatório, e só o hash fica no banco, com rotação e detecção de reuso.
- *Por quê:* o QA consegue inspecionar o token (jwt.io, `exp`, adulteração), que são casos clássicos de teste de API. E a consulta ao banco garante que o logout invalide tudo na hora.

**B. Tokens opacos, só no banco.** Mais simples, mas tira os testes de token adulterado ou expirado e o "decodifique o JWT".

**C. `express-session`/Passport (descartada).** Usa a hora real, não o relógio da sessão, e não dá o Bearer de forma natural.

## 5. O produto

### 5.1 Quem pode entrar

- **Usuários pré-cadastrados** (seção 6.1 do design geral, mais o `auth_bug_user`). Entram pelo **nome de usuário**, com a senha comum `gamebug123`. Ela aparece na tela de login e pode ser trocada pela variável `TEST_USERS_PASSWORD`. Não têm e-mail, não fazem recuperação de senha e a senha deles não pode ser trocada. Eles são compartilhados por todas as suítes.
- **Contas do cadastro.** Entram pelo **e-mail**. Ficam sem bugs, como o `qa_user` (design geral, 5.7), **exceto** as contas do domínio de teste de bugs (seção 6.3).
- O campo da tela é "Usuário ou e-mail": se tiver `@`, é tratado como e-mail.
- **Seed:** um campo opcional, dentro de "Opções de teste" na tela, e `seed` no corpo de `POST /api/auth/login`. Só vale para o `chaos_user` e é ignorado nos outros perfis.
- Erro de credencial é sempre **401 com a mesma mensagem genérica** ("Usuário ou senha inválidos."), sem revelar se o usuário existe. Conta pendente responde **403** "Confirme seu e-mail antes de entrar.".

### 5.2 Sessão e tokens

Cada login cria uma `TestSession`, como já acontece hoje, com caixa de areia e relógio próprios.

| Item | Valor (variável de ambiente) | Regra |
| --- | --- | --- |
| Token de acesso | 15 min (`ACCESS_TOKEN_MINUTES`) | JWT HS256 com `sub` (usuário), `sid` (sessão), `iat` e `exp`, contados no **relógio do login** (abaixo) |
| Token de renovação | dura até o fim da sessão | 32 bytes aleatórios, guardados como sha256 no banco; troca a cada uso |
| Inatividade | 30 min (`SESSION_IDLE_MINUTES`) | Sem requisição autenticada por 30 min, no relógio do login → a sessão cai |
| Duração máxima | 2 h (`SESSION_MAX_HOURS`) | 2 h depois do login, no relógio do login → a sessão cai, mesmo com uso contínuo |

**Relógio do produto e relógio do login (escolha do construtor, vinda da revisão).** O relógio de teste da Etapa 0 serve para viajar no tempo do **produto**. Um teste de aluguel avança 8 dias, e o usuário precisa continuar logado para conferir que o aluguel expirou. Se os prazos do login seguissem esse mesmo relógio, todo avanço acima de 30 min derrubaria a sessão. O novo login criaria outra sessão, com relógio e caixa de areia zerados, e o teste ficaria impossível. Por isso:

- Cada sessão tem dois deslocamentos: o do **produto** (`clockOffsetSeconds`, o da Etapa 0) e o do **login** (`authClockOffsetSeconds`, novo). O relógio do login é a hora real mais o deslocamento do login. Ele vale para o `iat`/`exp` do token, a inatividade e a duração máxima.
- `POST /api/test/clock/advance` continua avançando só o **produto**: avançar o relógio não desloga.
- Para testar os prazos do login, o mesmo corpo aceita `"afeta_login": true`, que avança **também** o relógio do login. Por exemplo, `{"minutos": 31, "afeta_login": true}` testa a inatividade, e `{"horas": 2, "afeta_login": true}` testa a duração máxima. O padrão é `false`.
- O relógio do login **só anda para frente**: o `POST /api/test/clock/reset` volta só o relógio do produto. Assim, um reset nunca deixa um token ou uma atividade "no futuro".
- `GET /api/test/clock` passa a devolver também `deslocamento_login_segundos`.
- As rotas `/api/test/clock*` contam como atividade, como qualquer requisição autenticada. O avanço com `afeta_login` mede a inatividade a partir da atividade **anterior** ao avanço; é isso que faz `{"minutos": 31, "afeta_login": true}` derrubar a sessão na requisição seguinte.

- **Onde viajam os tokens.**
  - A tela usa dois cookies `HttpOnly`, `SameSite=Strict`, e `Secure` em produção: `gb_access` e `gb_refresh`. O `gb_refresh` vai só em `/api/auth`.
  - O login também devolve o `access_token` no corpo, para a API e para o "Authorize" do Swagger.
  - O token de renovação vai só no cookie. Clientes de API usam o cookie jar, que o Playwright `request`, o Postman e o supertest já têm.
- **Guard.** Aceita `Authorization: Bearer` ou o cookie `gb_access`; o Bearer vence se vierem os dois. Ele valida a assinatura, depois o `exp` contra o relógio do login, e só então carrega a sessão. Recusa a sessão se ela tiver sido revogada, se estiver inativa ou se tiver passado da duração máxima. Em seguida marca a atividade, gravando a hora do relógio da sessão.
  - A atividade é gravada na hora do relógio do login.
  - Toda recusa responde **401** "Sessão expirada ou inválida.".
  - Inatividade e duração máxima também **revogam** a sessão, com o motivo gravado.
- **Renovação (`POST /api/auth/refresh`).** Recebe o cookie `gb_refresh`, revoga o token usado e emite um novo par (acesso e renovação).
  - Se chegar um token **já usado**, a sessão inteira é revogada (possível roubo) e a resposta é 401.
  - A renovação não conta como atividade do usuário para a inatividade. Se contasse, a renovação automática do site deixaria a sessão viva para sempre.
- **Logout (`POST /api/auth/logout`).** Revoga a sessão e todos os tokens de renovação no servidor, e apaga os cookies. Responde 204 e é idempotente (204 mesmo já deslogado).
- **`GET /api/auth/me`.** Devolve o usuário (nome de usuário ou e-mail, nome, tipo: pré-cadastrado ou conta) e a sessão (id, início, expiração máxima, hora do relógio, seed quando houver). **Nunca** devolve os bugs ativos.
- **Comportamento do site.**
  - Ao receber 401, o site tenta renovar uma vez, sem o usuário perceber, e repete a requisição.
  - Se a renovação falhar, vai para `/login` com o aviso "Sua sessão expirou. Entre novamente.", num `role="alert"`. O site não insiste numa segunda renovação.
  - Os tokens opacos de apresentação (seção 6.5) ficam guardados no `localStorage` junto com o `nonce`, e são apagados no logout e num login novo. Assim o site ainda sabe montar a interface depois que a sessão morre, inclusive depois de recarregar a página ou de usar um `storage_state` com a sessão expirada. São só tokens opacos, que não revelam o gabarito (design geral, 6.4).

### 5.3 Cadastro e confirmação

- **Cadastro (`POST /api/auth/register` e tela `/cadastro`):**
  - **nome:** de 2 a 60 caracteres;
  - **e-mail:** formato válido, até 254 caracteres, **normalizado para minúsculas e sem espaços** antes de gravar e de comparar;
  - **senha:** de 8 a 64 caracteres, com ao menos uma letra e um número;
  - **confirmação de senha:** só na tela.
  - Erros de validação → 422. E-mail já cadastrado → 409 "Este e-mail já está cadastrado.".
- A conta nasce **pendente**, e um e-mail de confirmação cai na caixa simulada com um **código de 6 dígitos** e um **link** (`/confirmar?token=…`). Os dois valem **24 h** no **relógio da conta** (seção 5.5).
- **Confirmar (`POST /api/auth/confirm` com `{ email, codigo }` ou `{ token }`, e tela `/confirmar`):** ativa a conta.
  - Código errado, expirado ou já usado → 422 com uma mensagem clara.
  - Um "reenviar código" gera um novo código e invalida o anterior.
  - Confirmar não faz login automático: a tela leva ao login com "Conta confirmada. Entre com seu e-mail e senha.".
- **Comparação de e-mails:** em todo fluxo de conta comum (login, cadastro, confirmação, recuperação, relógio da conta), o e-mail é normalizado (minúsculas, sem espaços) antes de comparar. A caixa de e-mail compara o destinatário sem diferenciar maiúsculas de minúsculas, como um provedor de e-mail real.
- **Limpeza:** contas pendentes há mais de 7 dias, em hora real, são apagadas por uma limpeza que roda na subida da API e a cada hora.

### 5.4 Recuperação de senha

- **`POST /api/auth/password/forgot` e tela `/esqueci-senha`, com `{ email }`.**
  - A resposta é sempre 202 com "Se o e-mail estiver cadastrado, enviaremos as instruções.", para não revelar quais e-mails têm conta.
  - Se a conta existir e estiver ativa, cai um e-mail com código de 6 dígitos e link (`/redefinir-senha?token=…`), válidos por **15 min** no relógio da conta.
  - Um pedido novo invalida o anterior.
- **`POST /api/auth/password/reset` e tela `/redefinir-senha`, com `{ email, codigo, nova_senha }` ou `{ token, nova_senha }`.**
  - Aplica a regra de senha do cadastro.
  - Código inválido ou expirado → 422.
  - Trocar a senha **revoga todas as sessões abertas** daquela conta.

### 5.5 Relógio da conta (escolha do construtor)

Cadastro, confirmação e recuperação acontecem **sem login**, então não existe relógio de sessão para os prazos dos e-mails. Para testar a expiração desses códigos sem esperar 15 min, **cada conta do cadastro tem um relógio próprio**. Ele funciona igual ao da sessão: só anda para frente, até 3650 dias, e tem reset.

| Rota | Para quê |
| --- | --- |
| `GET /api/test/account-clock?email=` | Hora atual da conta |
| `POST /api/test/account-clock/advance` com `{ email, dias?, horas?, minutos? }` | Avança o relógio da conta |
| `POST /api/test/account-clock/reset` com `{ email }` | Volta ao normal |

- As rotas não exigem login, assim como a caixa de e-mail. E-mail sem conta responde 404.
- Os prazos dos e-mails (24 h e 15 min) seguem esse relógio. Os prazos da **sessão** seguem o relógio da sessão, como já era.
- Fica documentado no guia como ferramenta de teste, ao lado do relógio da sessão.

### 5.6 Caixa de e-mail simulada

- **Telas:** `/inbox` pede o e-mail do destinatário, mostra a lista (remetente, assunto, data, lida ou não lida) e abre a mensagem, que é marcada como lida.
- **API:** `GET /api/inbox?to=`, `GET /api/inbox/{id}`, `POST /api/inbox/{id}/read` e `DELETE /api/inbox?to=`.
  - A leitura devolve assunto, corpo em texto e HTML, os links e, quando houver, o código, num campo próprio.
- **Acesso:** a caixa é aberta, sem login, porque os dados são fictícios. O isolamento vem do e-mail ser único. O guia recomenda que cada teste use `qa+<algo-único>@exemplo.test`.
- **Data:** os e-mails são datados pelo relógio da conta destinatária.
- **Limpeza:** os e-mails são apagados com a conta, ou depois de 7 dias.
- **Os e-mails desta etapa:**
  - "Confirme seu cadastro no GameBug";
  - "Seu novo código de confirmação";
  - "Redefinição de senha";
  - "Sua senha foi alterada".

### 5.7 Telas

| Rota | Tela | Localizadores (registro interno, não vai para a doc pública) |
| --- | --- | --- |
| `/login` | Login (seção 5.1, com usuários de teste e senha visíveis) | com `data-testid` |
| `/cadastro` | Criar conta | com `data-testid` |
| `/confirmar` | Confirmar cadastro (código ou link) e reenviar código | sem nada |
| `/esqueci-senha`, `/redefinir-senha` | Recuperação de senha | sem nada |
| `/inbox`, `/inbox/:id` | Caixa de e-mail | sem nada |
| Cabeçalho | Menu do usuário (nome, "Minha sessão", Sair) quando logado; "Entrar" quando não | com `data-testid` |
| `/minha-sessao` | Dados de `/api/auth/me`, relógio da sessão e botão "Resetar dados de teste" | sem nada |

- As telas "sem nada" continuam acessíveis, com roles, labels e textos corretos (design geral, 5.5).
- As rotas de produto das próximas etapas exigem login e redirecionam para `/login?volta=<rota>`.
- `/docs` e `/inbox` continuam abertas.

Esboço do login:

```
┌───────────────── Entrar ─────────────────┐
│ Usuário ou e-mail  [______________]      │
│ Senha              [______________]      │
│ ▸ Opções de teste                        │
│     Seed (só chaos_user) [______]        │
│ [ Entrar ]          Esqueci minha senha  │
│ Criar conta                              │
│──────────────────────────────────────────│
│ Usuários de teste: qa_user, auth_bug_user│
│ … · senha de todos: gamebug123           │
│ Ambiente de treino para QA: …            │
└──────────────────────────────────────────┘
```

## 6. Bugs da área

### 6.1 O catálogo (aprovado pelo Matheus)

| Código interno | Tipo | Severidade | Sintoma público | O que acontece |
| --- | --- | --- | --- | --- |
| `AUTH_LOGOUT_NAO_REVOGA` | funcional (API) | alta | "Logout: sessão continua válida" | O logout apaga os cookies e responde 204, mas não revoga nada no servidor. O token de acesso e o de renovação anteriores continuam funcionando. |
| `AUTH_INATIVIDADE_IGNORADA` | funcional | média | "Sessão: inatividade não desloga" | O guard não aplica a inatividade. A duração máxima continua valendo. |
| `AUTH_RENOVACAO_INSTAVEL` | intermitente | média | "Sessão: renovação falha de vez em quando" | A 3ª, a 6ª, a 9ª **tentativa** de renovação da sessão (e assim por diante) responde 401 sem trocar o token. O token enviado continua válido, então repetir a renovação funciona. É determinístico pela contagem de tentativas da sessão. No site, como ele tenta renovar uma vez só, o sintoma é "às vezes o site me desloga". Na API, é um 401 que some ao repetir. |
| `AUTH_CODIGO_RESET_EXPIRA_CEDO` | funcional (relógio) | média | "Senha: código de recuperação expira antes do prazo" | O código e o link de recuperação expiram em 5 min no relógio da conta, e não em 15. O e-mail continua dizendo 15. |
| `AUTH_EMAIL_DUPLICADO` | validação | média | "Cadastro: e-mail duplicado aceito" | O cadastro não normaliza o e-mail: `Ana@…` e `ana@…` viram duas contas. Nessas contas, o login, a confirmação, a recuperação e o relógio da conta usam o e-mail exatamente como foi digitado. A caixa de e-mail continua sem diferenciar maiúsculas, então os e-mails das duas contas caem na mesma caixa: o aluno vê dois e-mails de confirmação para "o mesmo" endereço. |
| `AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO` | acessibilidade (frontend) | baixa | "Login: aviso de sessão expirada não é anunciado" | O aviso "Sua sessão expirou…" aparece sem `role="alert"`, e o leitor de tela não avisa. |

**Ajuste do construtor:** o último bug era "erro de login sem anúncio". Ele virou "aviso de sessão expirada sem anúncio", porque um bug de frontend só é ativado por uma sessão. Num login que falhou, a sessão ainda não existe, então o site não teria como saber quem é o usuário. O tipo (acessibilidade) e a área ficaram iguais.

### 6.2 Escopo: bugs de sessão e bugs de conta

- **Bugs de sessão** (`AUTH_LOGOUT_NAO_REVOGA`, `AUTH_INATIVIDADE_IGNORADA`, `AUTH_RENOVACAO_INSTAVEL`, `AUTH_AVISO_EXPIRACAO_SEM_ANUNCIO`) são ativados pela sessão, como o motor já faz hoje.
  - Formam o **pacote `auth`** do `auth_bug_user`.
  - Entram no sorteio do `chaos_user`.
- **Bugs de conta** (`AUTH_CODIGO_RESET_EXPIRA_CEDO`, `AUTH_EMAIL_DUPLICADO`) acontecem em fluxos **sem login**, como o cadastro e a recuperação.
  - São ativados pelo **perfil da conta** (seção 6.3).
  - Não entram no sorteio, porque não há login de `chaos_user` nesses fluxos.
  - O catálogo ganha o campo `escopo: "sessao" | "conta"`, e o `draw` só considera os bugs de sessão.
- **Nesta etapa o `chaos_user` recebe os 4 bugs de sessão em todo login.** O catálogo sorteável tem 4 bugs, e o `CHAOS_BUG_COUNT` é 5. É aceito e temporário: a partir da Etapa 2 o catálogo cresce e o sorteio passa a variar. O algoritmo do sorteio não muda, para não quebrar as seeds já usadas.

### 6.3 Contas com bugs: o domínio `auth-bug.test` (escolha do construtor)

Contas criadas com e-mail terminado em **`@auth-bug.test`** recebem o perfil `auth`:
- os 2 **bugs de conta** valem nos fluxos de cadastro e recuperação dessa conta;
- as sessões dessa conta recebem também o **pacote `auth`** (os 4 bugs de sessão).

Qualquer outro domínio dá uma conta sem bugs.

O domínio fica documentado no guia de usuários de teste, assim como o nome `auth_bug_user`. É dado de teste público, e não uma pista escondida.

Para `AUTH_EMAIL_DUPLICADO`, o domínio é avaliado sem diferenciar maiúsculas de minúsculas. Assim, `Ana@Auth-Bug.test` também cai no perfil com bugs.

### 6.4 Usuário novo

- `auth_bug_user`, do tipo fixo, com o pacote `auth`. Entra em `PROFILES`, `PackName` e `PACKS`.
- O guia público lista o usuário e o domínio. O gabarito (quais bugs) fica só no catálogo e no banco.

### 6.5 Correção dos tokens opacos (pendência da Etapa 0)

- **O problema hoje:** o token opaco é `sha256(nonce:código)` e o `nonce` é público. Quem conhece o código de um bug consegue verificar se ele está ativo.
- **A correção:** cada bug de frontend ganha um **identificador de apresentação**, um campo `presentationId` com 16 hexadecimais aleatórios, fixo e gravado na definição do bug. Esse identificador não deriva do código.
  - O token passa a ser `sha256(nonce:presentationId)`.
  - O bundle do site conhece só os `presentationId` das variações que ele implementa, nunca o código nem a descrição.
  - O site calcula `sha256(nonce:presentationId)` e procura o resultado entre os 32 tokens.
- Continua sendo proteção de melhor esforço (design geral, 6.4): olhar a Network ou o localStorage não entrega o gabarito.
- Um teste interno garante que nenhum código de bug nem sintoma aparece no bundle do build (`apps/web/dist`).

### 6.6 Onde os bugs moram no código

- Todos os desvios ficam em `apps/api/src/bugs/` (definições em `definitions/auth.ts`) e são consultados por uma função única, `isActive(session | conta, código)`.
- No frontend, a variação fica num módulo `apps/web/src/presentation/`, que recebe só o `presentationId`.
- Cada bug tem teste interno com ele **ligado** (o sintoma acontece) e **desligado** (o comportamento do `qa_user`).
- Com `BUGS_ENABLED=false`, nenhum bug acontece, nem os de conta.

## 7. Documentação desta etapa

**Escrita antes do código, em `docs/produto/`:**
- `01-autenticacao.md`: login, sessão, prazos, renovação, logout, `/me`, mensagens de erro e critérios de aceite.
- `02-cadastro-e-recuperacao.md`: cadastro, confirmação, recuperação, regras de senha e e-mail, prazos e mensagens.
- `03-caixa-de-email.md`: a caixa, os e-mails da etapa (assunto e conteúdo) e a dica do e-mail único.
- `90-guia-de-teste.md`: usuários pré-cadastrados, senha, `auth_bug_user`, domínio `auth-bug.test`, seed, relógio da sessão e da conta, reset.

A documentação descreve **só o comportamento correto**: nenhum bug é citado.

**Swagger:** todas as rotas novas, nas tags Autenticação, Caixa de e-mail e Ferramentas de teste, com exemplos e todos os status, e o "Authorize" funcionando com o `access_token`. O `openapi.json` é atualizado.

**Segredos de exemplo (pendência da Etapa 0):** com `APP_ENV=production`, a API recusa subir com `SECRET_KEY` ou `ADMIN_PASSWORD` contendo "TROQUE". A `SECRET_KEY` passa a assinar tokens, então isso agora importa.

## 8. Critério de pronto

- O `qa_user`, e uma conta comum do cadastro, funcionam 100% conforme a documentação, em todas as rotas e telas da etapa.
- Cada um dos 6 bugs é reproduzível:
  - os de sessão, pelo `auth_bug_user` e pelo `chaos_user`, com qualquer seed nesta etapa;
  - os de conta, por uma conta `@auth-bug.test`.
- Cada bug tem teste interno ligado e desligado.
- Os prazos de 15 min, 30 min e 2 h (avançando com `afeta_login`) e os prazos dos e-mails (pelo relógio da conta) são testáveis sem esperar.
- Avançar o relógio do produto em dias **não** desloga ninguém.
- O Swagger cobre todas as rotas novas, e o `openapi:check` passa.
- O `docker compose up` sobe do zero, e o smoke inclui um login do `qa_user`.

## 9. Deixado para o construtor

- Esquema do banco: contas, tokens de renovação, códigos de e-mail, mensagens da caixa, campos novos na sessão.
- Biblioteca de JWT (com suporte a validar o `exp` contra uma data informada, isto é, o relógio da sessão).
- Hash de senha. Precisa ser forte e sem dependência nativa problemática no Windows ou Alpine.
- Desenho visual das telas, dentro do layout da Etapa 0.
- Texto exato das mensagens, desde que escrito na documentação antes.
- Frequência e forma da limpeza de contas pendentes e e-mails antigos.
