# GameBug — Etapa 8: Admin e caos completo
## Documento de design

> Complementa o design geral (`2026-11-28-site-jogos-qa-design.md`, seções 7, 8, 9.1, 10 e 11) e os das Etapas 1 a 7, que continuam valendo. Registra as decisões de 2026-12-13. Onde houver divergência, vale este.

---

## 1. Intenção e porquê

O site é um campo de treino "às cegas": o Matheus testa sem saber quais bugs estão ligados e depois confere. Até agora o gabarito só existia no banco e no código. A Etapa 8 entrega o **painel admin**, o lugar onde ele confere o que a suíte dele achou e monta cenários novos.

Perguntas que o painel precisa responder, olhando uma sessão depois que a suíte rodou:
- quais bugs estavam ligados nesta sessão, e o que cada um faz;
- em quais áreas do site a suíte mexeu, e quais bugs ligados ficaram em áreas que ela **nunca tocou** (esses não tinham como ser achados);
- que incidentes aconteceram, quando e se vieram por comando ou de surpresa;
- como reproduzir exatamente a mesma sessão (usuário + seed).

E, para montar cenários:
- ver o catálogo inteiro de bugs e os pacotes;
- criar um pacote próprio (escolhendo os bugs) e um usuário de teste novo que entra com ele;
- ver de antemão o que uma seed do `chaos_user` sorteia.

O Matheus delegou tudo ao construtor ("vc que me diga"). As regras abaixo são escolhas do construtor.

## 2. Objetivos, não objetivos e anti-objetivos

**Objetivos**
- Login de admin próprio (`admin` + `ADMIN_PASSWORD`), separado dos usuários de teste.
- Telas do admin em `/admin`: Sessões (lista e detalhe), Bugs, Pacotes, Usuários, Telas (localizadores) e Banco (esquema).
- Registro das **áreas exercitadas** por sessão, para o detalhe da sessão.
- Pacotes próprios e usuários de teste próprios, criados pelo admin.
- Prévia do sorteio do `chaos_user` por seed.
- Swagger separado do admin (`/api/admin/docs`), só com login de admin, e `openapi-admin.json` versionado e conferido como o público.

**Não objetivos**
- Placar, encerramento com sintomas e pontuação (Etapa 10).
- Limpeza automática de sessões antigas, limite de requisições geral e checklist de publicação (Etapa 9).
- Editar os pacotes fixos ou os bugs do catálogo pelo painel (o catálogo é código).
- Gerenciar as contas do cadastro além de listá-las.
- Reorganizar o menu do site (afazer separado, com brainstorming visual próprio).

**Anti-objetivos** (falharia mesmo funcionando)
- **O admin não tem bugs.** Ele é a referência; um bug no gabarito estraga o treino.
- **Nada do gabarito vaza para fora do admin:** nem nas rotas públicas, nem no Swagger público, nem no bundle do site (incluindo o pedaço do admin, que só mostra o que vem da API).
- Um token de usuário de teste nunca abre o admin, e o token do admin nunca vale nas rotas do produto.

## 3. Restrições

- Regras de todas as etapas: Problem Details com `detail` em pt-BR, validação → 422, `openapi.json` em dia, `check:bundle` limpo, migração gerada offline com `prisma migrate diff`, commits sem atribuição do Claude.
- Datas do admin em **hora real** (é o mundo do dono, não o da sessão). Onde mostrar o relógio da sessão, rotular como "relógio da sessão".
- O admin não cria `TestSession` e não aparece no histórico de sessões.
- O `chaos_user` continua sorteando `CHAOS_BUG_COUNT` bugs (padrão 5) de todos os 74 sorteáveis; isso já existe e não muda.

## 4. Abordagens consideradas (escolhas do construtor)

1. **Admin dentro do mesmo site (React), em `/admin`, num pedaço carregado só quando se entra no admin** — escolhida. Reaproveita o cliente da API, os componentes e o i18n; o nginx e o Docker não mudam. O risco é vazar gabarito no bundle; ele é coberto porque toda informação vem da API e o `check:bundle` continua varrendo todos os arquivos.
2. **Um app separado (`apps/admin`)** servido pelo nginx em `/admin`: isola melhor, mas duplica cliente, layout, build e Docker para um painel de um usuário só.
3. **Telas geradas pela API (HTML no servidor):** sem bundle para vazar, mas foge do padrão do projeto e duplica estilo.

## 5. O produto (regras corretas)

### 5.1 Login do admin

- `POST /api/admin/login` com `{ "usuario": "admin", "senha": "..." }`. A senha é a `ADMIN_PASSWORD` do ambiente, comparada em tempo constante.
- Certo → 200 `{ "usuario": "admin", "expira_em": "<hora real>" }` e o cookie `gb_admin` (HttpOnly, `SameSite=Strict`, `Path=/api/admin`, `Secure` quando a origem for https), com validade de **8 horas**, sem renovação.
- Errado → 401 "Usuário ou senha inválidos." (mesma mensagem para usuário e senha).
- **Proteção:** 5 tentativas erradas por IP em 1 minuto → 429 "Muitas tentativas. Tente de novo em 1 minuto." com `Retry-After`.
- `POST /api/admin/logout` → 204 e apaga o cookie (o token passa a ser recusado: lista de tokens revogados em memória até expirarem é suficiente, porque o admin é um só).
- `GET /api/admin/me` → 200 `{ "usuario": "admin", "expira_em" }` ou 401.
- Toda rota `/api/admin/*` (fora `login`) exige o cookie do admin → senão 401 "Faça login como admin.". O `Authorization: Bearer` de usuário de teste → 401 também.
- O cookie do admin nas rotas do produto não autentica ninguém (401 normal do produto).

### 5.2 Telas do admin (web)

- `/admin/login`: formulário (usuário, senha, "Entrar"). Sem link no site público; `<meta name="robots" content="noindex">` nas telas do admin.
- `/admin/*` sem login → vai para `/admin/login` e volta para a tela pedida depois.
- Layout próprio: barra lateral com **Sessões, Bugs, Pacotes, Usuários, Telas, Banco**, o nome "Admin" e "Sair". Sem cabeçalho, sino ou rodapé do site.
- Classificação de localizadores do admin: **com `data-testid`** em todas as telas (o admin não é alvo de treino, mas isso ajuda a automação do próprio dono).
- Desktop e celular (390×844): a barra lateral vira menu no celular.

### 5.3 Sessões

**Lista** — `GET /api/admin/sessions?usuario=&seed=&de=&ate=&pagina=`:
- 20 por página, mais novas primeiro. `de`/`ate` são datas (AAAA-MM-DD), em hora real, inclusivas. `usuario` é exato; `seed` é exata.
- Cada linha: `id`, `usuario`, `inicio`, `ultimo_acesso`, `seed`, `bugs` (quantidade), `status` (`ativa` ou `encerrada`) e `motivo` do encerramento.
- Uma sessão está `ativa` se não foi revogada e não passou da inatividade/duração máxima pelas regras da Etapa 1.
- Tela: filtros (usuário como combobox com os usuários de teste e os próprios, seed, de, até), tabela, paginação. Clicar numa linha abre o detalhe.

**Detalhe** — `GET /api/admin/sessions/:id` (404 "Sessão não encontrada."):
- o cabeçalho da lista, mais o deslocamento do relógio de teste ("relógio da sessão: +3 dias 2 h");
- **bugs ativos**: para cada um, código, área, tipo, severidade, descrição, sintoma, se é de frontend, e **`area_exercitada`** (sim/não);
- **áreas exercitadas**: cada área com a primeira vez (hora real) em que a sessão fez uma requisição dela;
- **incidentes**: tipo, origem (`comando` ou `surpresa`), início, fim e status;
- **eventos**: resets da caixa de areia e mudanças de relógio, em ordem;
- **reproduzir**: o texto "Entre como `<usuario>` com a seed `<seed>`" (sem seed: "Esta sessão não tem seed; os bugs vêm do pacote fixo do usuário.").
- Tela: resumo no topo, depois os bugs agrupados em "Em áreas que a sessão exercitou" e "Em áreas que a sessão não tocou", depois áreas, incidentes e eventos.

### 5.4 Áreas exercitadas

- Áreas: as mesmas do catálogo de bugs: `autenticacao`, `catalogo`, `checkout`, `incidentes`, `notificacoes`, `profile`, `rental`, `subscription` (a lista exata é a do catálogo; ver seção 10).
- A primeira requisição de uma sessão a uma rota do produto de uma área grava um evento `area` daquela área (uma vez por sessão e área). As rotas de ferramentas de teste, do admin, de saúde e de documentação não contam.
- O mapa rota → área fica num lugar só da API, coberto por teste que falha se surgir uma rota do produto sem área.
- O evento usa hora real (é para o admin). O reset da caixa de areia não apaga esses eventos.
- Bugs de frontend contam a área da tela onde aparecem, pela rota da API que a tela chama (aproximação aceita).

### 5.5 Bugs

- `GET /api/admin/bugs`: o catálogo inteiro (74 sorteáveis + os que não são de sessão, se houver), com código, área, tipo, severidade, descrição, sintoma, frontend, escopo e os **pacotes** (fixos e próprios) que o contêm.
- `GET /api/admin/chaos?seed=<seed>`: os bugs que o `chaos_user` sorteia com essa seed e o `CHAOS_BUG_COUNT` atual, e as surpresas de incidente da seed (horários relativos ao login). A seed segue o mesmo formato do login (422 fora dele).
- Tela: tabela com filtros (área, tipo, severidade, frontend, texto), contador "N de 74", e um quadro "Prévia do chaos_user" (campo seed + "Ver sorteio"). Mostra também as seeds conhecidas que sorteiam os bugs fora de pacote.

### 5.6 Pacotes

- `GET /api/admin/packs`: os fixos (nome, usuário, bugs; somente leitura) e os próprios (nome, bugs, usuários que o usam, criado em).
- `POST /api/admin/packs` `{ "nome", "bugs": [...] }` → 201:
  - `nome`: `^[a-z][a-z0-9_]{2,29}$`, único entre fixos e próprios (409 "Já existe um pacote com esse nome.");
  - `bugs`: 1 a 74 códigos, sem repetição, todos existentes e de escopo sessão (422 com o código errado no `detail`).
- `PUT /api/admin/packs/:nome` `{ "bugs" }` → 200. Fixo → 403 "Pacotes fixos não podem ser alterados.".
- `DELETE /api/admin/packs/:nome` → 204; em uso por um usuário → 409 "Pacote em uso por <usuario>."; fixo → 403.
- Mudança num pacote vale **no próximo login** dos usuários dele; sessões abertas mantêm o gabarito com que nasceram.
- Tela: lista dos fixos e dos próprios; criar/editar com uma lista de bugs com busca e caixas de marcar, agrupada por área; excluir com confirmação.

### 5.7 Usuários

- `GET /api/admin/users`: usuários de teste fixos (nome, tipo, pacote), usuários próprios (nome, pacote, criado em, última sessão) e contas do cadastro (e-mail, status, criado em).
- `POST /api/admin/users` `{ "usuario", "pacote" }` → 201:
  - `usuario`: `^[a-z][a-z0-9_]{2,29}$`, sem colidir com os fixos, com `admin` nem com outro próprio (409 "Já existe um usuário com esse nome.");
  - `pacote`: um pacote próprio ou fixo existente (422).
  - Entra com a senha comum dos usuários de teste e se comporta como um usuário de pacote fixo (sem seed; seed informada é ignorada como nos fixos).
- `DELETE /api/admin/users/:usuario` → 204: encerra as sessões abertas dele (motivo `usuario_removido`) e apaga o usuário. O histórico de sessões continua. Fixos → 403.
- Os usuários próprios aparecem na lista de usuários de teste do login do site? **Não** (ficam só no admin; quem os criou sabe o nome).
- Tela: três seções; criar usuário (nome + pacote como combobox); excluir com confirmação.

### 5.8 Telas e Banco

- `GET /api/admin/screens`: cada tela do site com a classificação `com_testid` ou `sem_nada` (o registro que hoje está em `apps/web/src/pages/locator-policy.ts` passa para o pacote compartilhado; o web e a API leem do mesmo lugar; o teste de política do web continua).
- `GET /api/admin/schema`: as tabelas do banco com colunas (nome no banco, tipo, nulo, padrão) e a descrição de cada uma (os comentários `///` do schema), mais um texto de como conectar por SQL no ambiente local (host, porta, banco; **sem senha**).
- Tela Telas: tabela rota → classificação. Tela Banco: lista de tabelas recolhíveis com as colunas e exemplos de consulta prontos ("bugs ativos da seed X", "áreas exercitadas por sessão").

### 5.9 Swagger do admin

- `/api/admin/docs` (Swagger UI) e `/api/admin/openapi.json`, só com o cookie do admin (sem ele → 401 em JSON; a UI mostra a tela de login do admin? não: devolve 401 e o usuário entra pelo `/admin/login` primeiro).
- Tag **Admin**, todas as rotas `/api/admin/*` com descrição em pt-BR, exemplos e status.
- `apps/api/openapi-admin.json` versionado e conferido pelo mesmo `openapi:check`.
- O `openapi.json` público não tem nenhuma rota `/api/admin` (teste).

## 6. Bugs da área

Nenhum (anti-objetivo). O catálogo continua com 74 sorteáveis.

## 7. Documentação

- O guia de teste público ganha uma linha: "Existe um painel do dono do site; ele não faz parte do treino." (sem endereço nem senha).
- O README do repositório e o `apps/api/src/bugs/README.md` explicam o painel: endereço, senha pela `ADMIN_PASSWORD`, o que cada tela mostra, e as consultas SQL de exemplo.
- `.env.example` já tem a `ADMIN_PASSWORD`; conferir que o `docker-compose.yml` repassa.

## 8. Critério de pronto

- Login, logout e a proteção de tentativas do admin funcionam; nenhum token cruza entre admin e produto (testes e2e).
- Uma suíte que mexe em catálogo e carrinho deixa as duas áreas como exercitadas e as outras não; o detalhe da sessão separa os bugs por isso.
- Criar pacote → criar usuário → entrar com ele no site → o detalhe da sessão mostra exatamente os bugs do pacote, e eles se comportam como bugs.
- A prévia do `chaos_user` bate com o que um login real com a mesma seed sorteia.
- `openapi.json` sem `/api/admin`; `openapi-admin.json` em dia; `check:bundle` limpo com o pedaço do admin no build.
- Docker do zero + verificação no navegador (desktop e 390×844) do roteiro: login admin, lista e detalhe de sessão, filtros, bugs, prévia do chaos, criar/editar/excluir pacote, criar/excluir usuário, telas, banco, sair.
- Suíte inteira, lint, formatação e tipos passando.

## 9. Deixado para o construtor

- Formato interno do token do admin e onde guardar os revogados.
- Tabelas novas para pacotes e usuários próprios, e o nome das colunas.
- Como o login resolve um usuário próprio (sem mudar o comportamento dos fixos).
- O mapa rota → área e onde a gravação acontece (interceptor, middleware ou guarda).
- Estilo visual do admin, dentro do visual atual do site.

## 10. Decisões do construtor depois da checagem

1. **O que conta como exercitar uma área** (substitui o detalhe da seção 5.4):
   - Conta toda requisição de uma sessão a uma rota do produto **marcadora**, com qualquer status (inclusive 401, 422 e 503).
   - **Não marcam nada** as chamadas que o site faz em toda página, para uma suíte de catálogo não marcar carrinho e notificações sem querer: `GET /api/auth/me`, `GET /api/session/flags`, `GET /api/cart`, `GET /api/notifications` e `GET /api/notifications/stream`.
   - `autenticacao`: o login conta (toda suíte loga; aproximação aceita e escrita no admin), assim como logout, renovação, cadastro, recuperação de senha e a caixa de e-mail.
   - `checkout`: as mutações do carrinho, cupons, checkout, pedidos e a biblioteca de compras.
   - `notificacoes`: marcar uma ou todas como lidas.
   - `incidentes`: qualquer requisição feita **enquanto um incidente está ativo** na sessão (o incidente pode ter vindo por comando ou de surpresa).
   - As demais áreas, pelas rotas delas (`/api/plans` e `/api/subscription*` → `subscription`; aluguel → `rental`; perfil, avatar, preferências e lista de desejos → `profile`; jogos e avaliações → `catalogo`).
   - O mapa fica num lugar só; um teste falha se aparecer uma rota do produto sem área e fora da lista de não marcadoras.
   - O §8 é conferido por um teste da API (sem o navegador).
2. **Relógio dos eventos:** `session_events` ganha a coluna `real_at` (hora real, preenchida com `at` nas linhas antigas). A lista do admin ordena por `real_at` e mostra o relógio da sessão como segundo valor. A partir da Etapa 8 passam a ser gravados também `clock_advance` e `clock_reset`; sessões antigas ficam sem esse histórico.
3. **Status da sessão:** `ativa`/`encerrada` pelas regras **corretas** da Etapa 1 (relógio do login e limites do ambiente), ignorando bugs. Sem motivo gravado, o admin mostra o motivo calculado (`inatividade` ou `duracao_maxima`), sem gravar no banco.
4. **O admin ignora o produto por completo:** `/api/admin` fica fora dos incidentes (middleware e o corte do nginx), do registro de acesso, das áreas e de qualquer guarda de sessão. Cookies do produto enviados ao admin são ignorados.
5. **Contas do cadastro:** aparecem na lista (filtro pelo e-mail exato no campo usuário). O detalhe mostra os bugs da sessão e os bugs da conta (`Account.activeBugs`), rotulados. O texto de "reproduzir" tem versões próprias para contas do cadastro, para o `qa_user` (sem bugs) e para o `unstable_user` (seed só de incidentes).
6. **Prévia do chaos:** mostra também o `CHAOS_BUG_COUNT` e o `BUGS_ENABLED` atuais. As seeds conhecidas só aparecem quando o `CHAOS_BUG_COUNT` é 5; fora disso, com o aviso de que valem só para 5.
7. **Fuso dos filtros `de`/`ate`:** horário de Brasília (`America/Sao_Paulo`).
8. **Limite de tentativas do admin:** por IP como a API enxerga (atrás do nginx, na prática um limite global); bloqueado, até a senha certa recebe 429 até passar o minuto. Aceito para um admin só.
9. **Usuário próprio recriado com o mesmo nome** herda o histórico de sessões do antigo (o histórico é por nome). Aceito.
