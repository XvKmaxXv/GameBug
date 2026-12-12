# GameBug — Etapa 7: Tempo real e incidentes
## Documento de design

> Complementa o design geral (`2026-11-28-site-jogos-qa-design.md`, seções 5.9 e 5.10) e os das Etapas 1 a 6, que continuam valendo. Registra as decisões de 2026-12-12. Onde houver divergência, vale este.

---

## 1. Intenção e porquê

A Etapa 7 entrega:
- **notificações em tempo real**: o servidor empurra avisos para a tela, sem recarregar. Eles aparecem como toast e ficam guardados no sino do cabeçalho;
- **incidentes**: falhas que acontecem durante a sessão, como em sites reais. Podem ser disparadas sob comando, pela API de teste, ou chegar de surpresa no `unstable_user` e no `chaos_user`;
- o **comportamento correto do site durante e depois de cada incidente**: mensagem amigável, carrinho preservado, nenhuma cobrança duplicada, "Tentar de novo" e volta automática;
- os **bugs de resiliência**, num usuário novo, o `resilience_bug_user`.

O treino tem dois lados:
- testar a resiliência do site;
- deixar a suíte resiliente, distinguindo "o site caiu" de "o site tem bug".

As notificações também treinam uma das fontes clássicas de teste instável: esperar por algo que **o servidor manda**, e não pela resposta de um clique.

O Matheus delegou tudo ao construtor: "vc é o desenvolvedor, eu falei o que eu preciso e o que o site precisa fazer". As regras abaixo são escolhas do construtor.

## 2. Objetivos, não objetivos e anti-objetivos

**Objetivos**
- Canal em tempo real por sessão (`GET /api/notifications/stream`), com notificações e eventos de incidente.
- Notificações guardadas na sessão, com o sino no cabeçalho (contador de não lidas, painel, marcar como lida, marcar todas).
- Toasts que somem sozinhos, anunciados ao leitor de tela.
- Avisos do produto pelo relógio da sessão:
  - aluguel perto de vencer;
  - fim do teste grátis;
  - cobrança da assinatura (aprovada ou recusada);
  - promoção de jogo da lista de desejos perto de acabar;
  - pedido confirmado.
- As preferências do perfil (Etapa 6) passam a ter efeito.
- Cinco tipos de incidente, sob comando e de surpresa, só na sessão onde acontecem, gravados no banco.
- O site lida bem com cada incidente, conforme a documentação.
- Os 12 bugs da seção 8, cada um reproduzível e com teste interno ligado e desligado.
- Documentação oficial (`docs/produto/09-notificacoes-e-incidentes.md`) antes do código, mais o guia de teste, o gabarito e o Swagger.

**Não objetivos**
- Painel admin com os incidentes de cada sessão (Etapa 8). Nesta etapa, eles ficam na tabela, consultável por SQL.
- Notificações push do navegador (API Notification, service worker).
- Incidentes que afetam o site inteiro ou outras sessões.
- As pendências das revisões das Etapas 0 a 6 e a reorganização do menu (ficam para o polimento, Etapa 9).

**Anti-objetivos**
- Um incidente de uma sessão afetar outra sessão, um visitante sem login ou o `/api/health`.
- Um incidente de surpresa no `qa_user`, numa conta do cadastro ou num usuário fixo com bugs. Sob comando, qualquer sessão pode ter incidente: o incidente não é bug.
- Um bug de resiliência no `qa_user`, numa conta do cadastro ou com `BUGS_ENABLED=false`.
- Surpresas não reproduzíveis: a mesma seed sempre gera a mesma agenda.
- Surpresas tão frequentes que nenhum fluxo de 1 minuto consegue terminar no `unstable_user`.
- O tempo real sem saída: as ferramentas de teste (`/api/test/*`) nunca são afetadas por incidente, para a suíte sempre conseguir encerrá-lo.
- Pistas de bug ativo no navegador, ou `data-testid` nas telas "sem nada".

## 3. Restrições

- Valem todas as regras do `CLAUDE.md` e das etapas anteriores:
  - bugs só por `isActive` e `presentationId`;
  - erros em Problem Details, com 422 na validação;
  - Swagger com `openapi:check`;
  - `check:bundle`;
  - commits sem atribuição.
- Tudo desta etapa exige login (401 sem sessão).
- **Dois relógios:**
  - os avisos do produto seguem o **relógio da sessão** (`now(session)`);
  - os incidentes duram **segundos de hora real**, porque simulam uma queda de verdade. Avançar o relógio de teste não encerra nem adianta incidente.
- O nginx já está pronto para o tempo real (`proxy_buffering off`, `proxy_read_timeout 1h`).

## 4. Abordagens consideradas (escolhas do construtor)

**Canal em tempo real**
- **Server-Sent Events (escolhida).** Uma conexão HTTP longa, só do servidor para a tela:
  - o navegador reconecta sozinho, com o `Last-Event-ID`;
  - passa pelo nginx atual;
  - usa o mesmo cookie de login;
  - aparece na aba Network e no Playwright como uma requisição comum.
  Para API pura (sem navegador), a rota aceita também o `Authorization: Bearer`.
- *Descartada:* WebSocket. A tela não precisa mandar nada pelo canal. Exigiria biblioteca nova e outra forma de autenticar, sem ganho de treino.
- *Descartada:* só polling. Não treina "esperar o que o servidor empurra".

**Notificações do produto: gravadas e conferidas pelo relógio (escolhida).**
- As notificações ficam numa tabela da sessão. Os avisos que dependem de data são **calculados de forma idempotente**: uma chave por aviso, gravada uma vez só.
- O cálculo roda:
  - quando a tela lista as notificações;
  - a cada 5 segundos de hora real, enquanto o canal está aberto;
  - logo depois de um avanço do relógio.
- Assim, avançar 6 dias faz o aviso "Seu aluguel vence amanhã" chegar em segundos, sem tarefa agendada global.
- Os avisos de evento (pedido pago, cobrança) são gravados e empurrados na hora.
- *Descartada:* um agendador global com fila. Não combina com um relógio por sessão.

**Incidentes: filtro global por sessão (escolhida).**
- Antes das rotas, um filtro do NestJS identifica a sessão pelo token, só lendo, sem marcar atividade. Se ela tem incidente em andamento, o filtro aplica o efeito: 503, atraso ou queda da conexão.
- Visitantes, `/api/health`, `/api/test/*` e a documentação passam direto.
- *Descartada:* checar o incidente em cada serviço. Espalharia o código e deixaria rotas de fora.

**Agenda de surpresas calculada no login (escolhida).** No login do `unstable_user` e do `chaos_user`, a agenda inteira da sessão é gerada pela seed e gravada como incidentes futuros. É determinística, cobre as 2 horas da sessão e dá para consultar.

## 5. O produto (regras corretas)

### 5.1 Notificações

Cada notificação tem:
- `id`;
- `tipo`;
- `titulo`;
- `mensagem`;
- `link` (caminho do site, ou null);
- `criada_em` (relógio da sessão);
- `lida`.

| Tipo | Quando | Título | Mensagem | Link |
| --- | --- | --- | --- | --- |
| `pedido_confirmado` | Pedido pago (cartão aprovado ou Pix confirmado) | "Pedido GB-XXXX confirmado" | "Seu pagamento foi aprovado." | `/pedidos/{id}` |
| `aluguel_vencendo` | Faltam 24 horas ou menos para o vencimento de um aluguel ativo | "Seu aluguel vence amanhã" | "O aluguel de <jogo> vence em DD/MM/AAAA às HH:MM." | `/biblioteca?aba=alugados` |
| `aluguel_vencido` | O aluguel venceu sem renovação | "Seu aluguel terminou" | "O aluguel de <jogo> terminou. Renove para continuar jogando." | `/biblioteca?aba=alugados` |
| `teste_terminando` | Faltam 24 horas ou menos para o fim do teste grátis, sem cancelamento | "Seu teste grátis termina amanhã" | "A primeira cobrança do plano <plano> será em DD/MM/AAAA." | `/assinatura` |
| `cobranca_aprovada` | Cobrança da assinatura aprovada (assinatura, renovação, upgrade, pendência) | "Cobrança da assinatura aprovada" | "<Descrição> — plano <plano>: R$ X." | `/assinatura` |
| `cobranca_recusada` | Cobrança da assinatura recusada | "Pagamento da assinatura recusado" | "Atualize o pagamento para manter o acesso aos jogos do plano." | `/assinatura` |
| `promocao_terminando` | Faltam 24 horas ou menos para acabar a promoção de um jogo da lista de desejos | "Promoção termina amanhã" | "<jogo>, da sua lista de desejos, está por R$ X até DD/MM/AAAA." | `/jogos/{slug}` |
| `manutencao_programada` | Aviso de manutenção (5.3) | "Manutenção programada" | "O site entra em manutenção em N segundos." | null |
| `manutencao_concluida` | Fim da manutenção | "Manutenção concluída" | "Tudo funcionando de novo." | null |

**Regras**
- Cada aviso por data sai **uma vez** por sessão e por objeto:
  - por aluguel e vencimento: uma renovação gera um novo aviso para o novo vencimento;
  - por teste grátis;
  - por jogo e promoção.
- **Avanço grande:** se o relógio pula o aviso e o vencimento, sai só o `aluguel_vencido`, sem o `aluguel_vencendo`. O mesmo vale para a promoção: promoção já acabada não gera aviso.
- **Preferência "Avisos de aluguel e assinatura"** desligada: não saem `aluguel_vencendo`, `aluguel_vencido`, `teste_terminando`, `cobranca_aprovada` nem `cobranca_recusada`. Os outros saem sempre.
- **Preferência "Receber ofertas por e-mail"** ligada: só para contas do cadastro, o `promocao_terminando` também chega por e-mail.
- **E-mail de aviso:** contas do cadastro com "Avisos" ligada recebem também por e-mail o `aluguel_vencendo` e o `teste_terminando` (seção 5.6). Usuários de teste não têm e-mail.
- **Ordem:** da mais nova para a mais antiga (`criada_em` e, no empate, a ordem de criação).
- **Ao vivo:** cada notificação nova vai pelo canal em tempo real para todas as abas abertas da sessão.
- O reset da caixa de areia apaga as notificações. Aluguéis e assinatura voltam ao estado inicial, e os avisos são calculados de novo a partir dele.

### 5.2 Sino e toasts (tela)

**Sino** no cabeçalho (desktop e menu do celular), para quem está logado:
- botão "Notificações", com o contador de não lidas (até "9+"). Sem não lidas, não há contador;
- abre um painel com as 20 mais novas. Cada uma mostra título, mensagem e "há N minutos" (pelo relógio da sessão). As não lidas ficam destacadas;
- clicar numa notificação marca como lida e, se ela tem link, navega até ele;
- "Marcar todas como lidas" zera o contador;
- painel vazio: "Nenhuma notificação por enquanto.";
- Esc ou clique fora fecha o painel, e o foco volta ao sino.

**Toasts**
- Cada notificação que chega ao vivo aparece como toast no canto inferior direito, com título e mensagem.
- Some sozinho em 6 segundos. O botão "Fechar" tira antes.
- No máximo 3 ao mesmo tempo: o mais antigo sai primeiro.
- Os toasts ficam numa região `aria-live="polite"` (manutenção: `assertive`).
- Ao reconectar o canal, a tela não repete toasts de notificações que já mostrou.
- Notificações que chegam pela listagem (ao abrir a página) não viram toast.

**Canal na tela**
- Abre ao logar e fecha ao sair.
- Quando cai, o navegador reconecta sozinho. A cada reconexão, a tela relista as notificações, para o contador ficar certo.

### 5.3 Incidentes

| Tipo | O que acontece na sessão |
| --- | --- |
| `fora_do_ar` | Toda rota da API responde **503** "O GameBug está fora do ar no momento. Tente de novo em instantes.", com `Retry-After` (segundos que faltam, arredondado para cima). O canal em tempo real é encerrado e recusa reconexão com 503 |
| `pagamento_fora` | Só as rotas de pagamento respondem **503** "O pagamento está indisponível no momento. Tente de novo em instantes.", com `Retry-After`: `POST /api/checkout`, `POST /api/orders/{id}/pix/confirm`, `POST /api/subscription`, `PATCH /api/subscription`, `PUT /api/subscription/card`, `POST /api/subscription/retry` e `POST /api/rentals/{id}/renew`. Vale pela rota, qualquer que seja o corpo (inclusive teste grátis e downgrade). O resto funciona |
| `manutencao` | Primeiro o **aviso**: notificação `manutencao_programada` e evento ao vivo, `aviso_segundos` antes. Depois, durante `segundos`, toda rota responde **503** "Estamos em manutenção. Voltamos em instantes.", com `Retry-After`. No fim, notificação `manutencao_concluida` |
| `lentidao` | Toda rota da API demora `atraso_ms` a mais para responder (padrão 3000 ms), inclusive as respostas de erro |
| `queda_conexao` | A **próxima** ação que altera dados (`POST`, `PUT`, `PATCH` ou `DELETE`) dentro do prazo é **processada pelo servidor**, mas a conexão cai antes da resposta: o navegador recebe um erro de rede. Depois disso, o incidente acaba. Se nenhuma ação acontecer no prazo, acaba sem efeito |

**O que nunca é afetado** (inclusive no `fora_do_ar` e na `manutencao`):
- `/api/test/*`;
- `/api/health`;
- a documentação da API (`/api/docs`, `/api/redoc`, `/api/openapi.json`);
- visitantes sem login;
- outras sessões.

**Regras**
- Uma sessão tem **no máximo um incidente em andamento**. A manutenção avisada conta como em andamento desde o aviso.
- O 503 é Problem Details, com `title` "Serviço indisponível".
- Durante `fora_do_ar` e `manutencao`, a renovação do token também responde 503, mas **não derruba a sessão**: quando o serviço volta, a sessão continua válida. A inatividade da sessão segue contando, como num site real.
- **Ação que nunca chegou não tem efeito:** uma ação respondida com 503 não altera nada. O carrinho, os pedidos, a assinatura e os aluguéis continuam como estavam.
- **Queda de conexão no checkout:** o pedido é criado. Repetir o `POST /api/checkout` com a **mesma** `Idempotency-Key` devolve o **mesmo** pedido (**200**, regra da Etapa 3 para a repetição), sem cobrar de novo.
- **Como a queda chega ao navegador:** a API fecha a conexão sem responder, e o nginx também fecha a conexão do navegador sem responder (`return 444` no lugar do 502). Para o navegador e para um cliente HTTP, é um erro de rede, sem status. No servidor de desenvolvimento do Vite, chega como 502; a tela trata os dois casos igual.
- **Cobranças pelo relógio durante incidente:** renovações e o fim do teste grátis (calculados na leitura) **esperam** enquanto houver `fora_do_ar`, `manutencao` em andamento ou `pagamento_fora`. Quando o incidente acaba, a próxima leitura faz as cobranças com as mesmas datas de antes. Os avisos por data também não são calculados durante `fora_do_ar` e `manutencao`.
- **Reset:** `POST /api/test/reset` e `POST /api/test/clock/reset` **não mexem** em incidentes nem na agenda de surpresas. O reset da caixa de areia apaga as notificações, então os avisos podem sair de novo. Voltar o relógio não apaga notificações: os avisos já dados não se repetem.
- **Canal e inatividade:** abrir o canal conta como uma requisição (marca atividade uma vez). O canal aberto **não** mantém a sessão viva: a cada 5 s ele confere se a sessão continua válida (sem marcar atividade) e se fecha quando ela foi revogada, venceu a inatividade ou a duração máxima. O token de acesso vencer com o canal aberto não fecha o canal.
- **Evento ao vivo:** o canal manda `incidente` ao começar e ao acabar cada incidente, quando o canal está aberto. No `fora_do_ar`, o canal cai, e a volta se percebe na reconexão.

### 5.4 Incidentes sob comando (ferramentas de teste)

| Rota | O que faz |
| --- | --- |
| `POST /api/test/incident` | Dispara um incidente na sessão. Corpo: `{ tipo, segundos?, aviso_segundos?, atraso_ms? }`. Responde **201** com o incidente |
| `GET /api/test/incident` | `{ atual, proximos }`: o incidente em andamento (ou null) e os próximos agendados da sessão (surpresas) |
| `DELETE /api/test/incident` | Encerra o incidente em andamento (inclusive uma manutenção ainda no aviso). **204**, também sem incidente. Não cancela as surpresas futuras |
| `DELETE /api/test/incident/surpresas` | Cancela as surpresas futuras da sessão. **204** |

**Parâmetros**

| Campo | Regra |
| --- | --- |
| `tipo` | Obrigatório, um dos cinco |
| `segundos` | Duração, de 1 a 600. Padrão: 30. Na manutenção, é a duração da manutenção em si, depois do aviso |
| `aviso_segundos` | Só na manutenção, de 0 a 300. Padrão: 30 |
| `atraso_ms` | Só na lentidão, de 500 a 10000. Padrão: 3000 |

**Erros**
- Campo fora da regra, ou campo que não vale para o tipo → **422**.
- Já há incidente em andamento → **409** "Já existe um incidente em andamento nesta sessão.".

**Incidente** na resposta:
- `id`;
- `tipo`;
- `origem` (`comando` ou `surpresa`);
- `aviso_em` (só manutenção, ou null);
- `inicio`;
- `fim` (hora real, ISO);
- `atraso_ms` (ou null);
- `status`: `agendado`, `avisado`, `em_andamento` ou `encerrado`.

### 5.5 Incidentes de surpresa

- Valem só para o **`unstable_user`** e o **`chaos_user`**.
- O `unstable_user` passa a aceitar `seed` no login, como o `chaos_user`. Sem seed, uma é gerada. `GET /api/auth/me` mostra a seed dos dois.
- No login, a agenda das 2 horas da sessão é sorteada pela seed (mesma seed, mesma agenda, contada a partir da hora do login):

| Usuário | Primeira surpresa | Intervalo entre o fim de uma e o começo da próxima | Duração |
| --- | --- | --- | --- |
| `unstable_user` | entre 60 s e 120 s depois do login | entre 120 s e 240 s | entre 10 s e 30 s |
| `chaos_user` | entre 180 s e 300 s depois do login | entre 300 s e 480 s | entre 10 s e 30 s |

- **Tipo:** sorteado entre os cinco.
- **Parâmetros:**
  - manutenção: 15 s de aviso;
  - lentidão: atraso sorteado entre 2000 e 5000 ms;
  - queda de conexão: o prazo é a duração.
- **Ritmo:** um teste de até 1 minuto, logo depois do login, nunca pega surpresa. Uma suíte de 10 minutos costuma pegar duas a quatro.
- **Conflito:** se a hora de uma surpresa chega com um incidente sob comando em andamento, essa surpresa é pulada.
- A agenda aparece em `GET /api/test/incident` (`proximos`). A suíte pode cancelá-la com `DELETE /api/test/incident/surpresas`.

### 5.6 E-mails novos (contas do cadastro)

| Assunto | Quando | Conteúdo |
| --- | --- | --- |
| **Seu aluguel de <jogo> vence amanhã** | Com o `aluguel_vencendo`, se "Avisos" ligada | Jogo, data e hora do vencimento, e link para `/biblioteca?aba=alugados` |
| **Seu teste grátis termina amanhã** | Com o `teste_terminando`, se "Avisos" ligada | Plano, data e valor da primeira cobrança, e link para `/assinatura` |
| **<jogo> em promoção até amanhã** | Com o `promocao_terminando`, se "Ofertas por e-mail" ligada | Jogo, preço com a promoção, preço antigo, fim da promoção e link para `/jogos/{slug}` |

### 5.7 O site durante os incidentes (tela)

**Fora do ar e manutenção**
- Ao receber um 503 com essas mensagens, a tela mostra, **por cima da página atual**, um aviso de página inteira, com `role="alert"`:
  - "O GameBug está fora do ar" ou "Estamos em manutenção";
  - a mensagem da API;
  - "Tentaremos de novo em N s";
  - o botão "Tentar de novo".
- A página de baixo **não é desmontada**: formulário preenchido, carrinho e posição continuam.
- A tela tenta de novo sozinha (`GET /api/auth/me`), no tempo do `Retry-After` (mínimo 2 s e máximo 10 s), até voltar.
- Ao voltar:
  - o aviso some;
  - a tela recarrega os dados da página;
  - aparece o toast "Conexão restabelecida.".
- Durante o aviso, o resto da tela fica inerte (`inert`), e o foco vai para o botão "Tentar de novo".

**Pagamento fora**
- O checkout, a assinatura e a renovação mostram a mensagem da API, num alerta perto do botão, com "Tentar de novo".
- O carrinho e o formulário continuam preenchidos.
- Nenhum pedido é criado.

**Lentidão**
- Botões de ação continuam com "Processando..." e desativados, como já são.
- Se uma ação da tela passa de **5 s** sem resposta, aparece embaixo do botão "Isso está demorando mais que o normal.".

**Queda de conexão**
- Num erro de rede, a tela mostra "Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.", com "Tentar de novo".
- No **checkout**, "Tentar de novo" repete com a **mesma** `Idempotency-Key` (já é a regra da Etapa 3): o pedido já criado é mostrado, sem duplicar.
- **Ações que não são de pagamento** (carrinho, lista de desejos, perfil...) mostram o mesmo erro. Ao tentar de novo, a tela relê os dados antes, para não repetir uma ação que já foi gravada (por exemplo, adicionar duas vezes o mesmo jogo ao carrinho).

**Manutenção avisada**
- O aviso chega como toast assertivo e no sino.
- Uma faixa fixa no topo mostra "Manutenção em N s", até a manutenção começar.

### 5.8 API de notificações

Tag **"Notificações"**.

| Rota | O que faz |
| --- | --- |
| `GET /api/notifications` | `{ itens, nao_lidas }`: as 50 mais novas da sessão, já com os avisos por data calculados |
| `POST /api/notifications/{id}/read` | Marca como lida. **204**. De outra sessão ou inexistente → **404** "Notificação não encontrada." |
| `POST /api/notifications/read-all` | Marca todas como lidas. **204** |
| `GET /api/notifications/stream` | `text/event-stream` |

**Eventos do canal** (`GET /api/notifications/stream`):
- `notificacao`: os dados de uma notificação. O campo `id:` do evento é a sequência da notificação na sessão;
- `incidente`: `{ status, tipo, aviso_em, inicio, fim }`, sem `origem`;
- um comentário de vida (`: ping`) a cada 15 s.

**Reconexão:** com o cabeçalho `Last-Event-ID`, o canal reenvia as notificações criadas depois dele.

**Validação:** `id` que não é UUID → 404, como inexistente.

O Swagger documenta o canal com exemplos dos eventos.

## 6. Localizadores (registro interno)

| Tela | Classificação |
| --- | --- |
| Sino e painel de notificações | com `data-testid` |
| Toasts | sem `data-testid` (localizar pela região viva e pelo texto) |
| Aviso de fora do ar e de manutenção, faixa de manutenção, alertas de pagamento e de conexão | sem `data-testid` |

## 7. Estado inicial

- Nenhuma notificação, nenhum incidente sob comando.
- Os aluguéis iniciais (Etapa 4) e a assinatura inicial (Etapa 5) seguem como estão. Os avisos aparecem quando o relógio chega neles.
- `unstable_user` e `chaos_user`: agenda de surpresas gerada no login.

## 8. Bugs da área

Todos são de escopo `sessao`, no **pacote `resilience`** (os 12), para o usuário novo **`resilience_bug_user`**, e entram no sorteio do `chaos_user`. O `resilience_bug_user` não tem surpresas: os incidentes dele são disparados sob comando.

| Código interno | Tipo | Severidade | Sintoma público | O que acontece |
| --- | --- | --- | --- | --- |
| `INC_CARRINHO_PERDIDO` | funcional (API) | alta | "Incidente: carrinho esvazia depois da queda" | Na primeira requisição depois do fim de um `fora_do_ar` ou de uma `manutencao`, o carrinho da sessão é esvaziado (cupom incluso) |
| `INC_RETRY_DUPLICA_PEDIDO` | funcional (API) | crítica | "Incidente: tentar de novo após queda cobra duas vezes" | Se um checkout foi cortado pela `queda_conexao`, repetir com a mesma `Idempotency-Key` cria um segundo pedido pago, em vez de devolver o primeiro |
| `INC_STATUS_500` | api | média | "Incidente: queda responde 500 em vez de 503" | No `fora_do_ar`, as ações que alteram dados (`POST`, `PUT`, `PATCH`, `DELETE`) respondem 500 "Erro interno.", sem `Retry-After` nem `motivo`. As leituras (`GET`) seguem com o 503 certo |
| `INC_PEDIDO_FANTASMA` | funcional (API) | alta | "Incidente: pedido criado durante a queda do pagamento" | No `pagamento_fora`, o `POST /api/checkout` responde 503, mas cria um pedido `recusado` com os itens do carrinho (o carrinho fica igual) |
| `INC_LENTIDAO_SEM_FIM` | desempenho (API) | média | "Incidente: lentidão continua depois do fim" | A lentidão continua por mais 60 s depois do fim do incidente |
| `NTF_LIDA_NAO_PERSISTE` | funcional (API) | média | "Notificações: lida volta a não lida" | `POST /api/notifications/{id}/read` responde 204, mas não grava. Ao recarregar, ela volta a não lida. "Marcar todas" funciona |
| `NTF_AVISO_ATRASADO` | data (API) | alta | "Notificações: aviso de aluguel chega depois do vencimento" | O `aluguel_vencendo` só é gerado depois que o aluguel venceu (junto com o `aluguel_vencido`) |
| `NTF_IGNORA_PREFERENCIA` | funcional (API) | média | "Notificações: avisos chegam com a preferência desligada" | Com "Avisos de aluguel e assinatura" desligada, os avisos de aluguel e assinatura continuam saindo |
| `INC_TELA_BRANCA` | visual (frontend) | crítica | "Incidente: tela branca quando o site cai" | No 503 de `manutencao`, a página atual é desmontada e sobra a tela vazia, sem aviso nem botão. Só volta recarregando, e o formulário preenchido se perde. No `fora_do_ar`, o aviso aparece normalmente |
| `INC_SEM_RECUPERACAO` | funcional (frontend) | alta | "Incidente: site não volta sozinho depois da queda" | O aviso de fora do ar não tenta de novo sozinho. "Tentar de novo" só funciona depois de recarregar a página |
| `NTF_TOAST_REPETIDO` | intermitente (frontend) | média | "Notificações: toasts repetidos ao reconectar" | A cada reconexão do canal, a tela mostra de novo como toast todas as notificações não lidas |
| `NTF_SEM_ANUNCIO` | acessibilidade (frontend) | média | "Notificações: avisos não são anunciados" | Os toasts ficam fora de região viva (`aria-live`), e o contador do sino não tem texto acessível ("3 não lidas") |

- Os de frontend ganham `presentationId` aleatórios e nomes neutros no web: `INC_TELA_BRANCA`, `INC_SEM_RECUPERACAO`, `NTF_TOAST_REPETIDO` e `NTF_SEM_ANUNCIO`.
- Áreas novas no catálogo:
  - `incidentes`, prefixo `INC_`;
  - `notificacoes`, prefixo `NTF_`.
- O catálogo sorteável passa a ter **74 bugs** (62 + 12). As seeds documentadas mudam de sorteio de novo, e o guia de teste avisa.
- O gabarito (`apps/api/src/bugs/README.md`) documenta como reproduzir cada um. Exemplo, `INC_RETRY_DUPLICA_PEDIDO`: com o `resilience_bug_user`, dispare `queda_conexao`, pague com cartão aprovado, e repita o `POST /api/checkout` com a mesma chave.

## 9. Documentação

- `docs/produto/09-notificacoes-e-incidentes.md`, **antes do código**. Leva as regras da seção 5, as mensagens e os critérios de aceite, só com o comportamento correto. A agenda das surpresas fica no guia de teste.
- `docs/produto/03-caixa-de-email.md`: os 3 e-mails novos.
- `docs/produto/08-area-do-usuario.md`: as preferências agora têm efeito.
- `docs/produto/00-introducao.md`: a área nova.
- `docs/produto/90-guia-de-teste.md`, com:
  - o `resilience_bug_user`;
  - o `unstable_user` com seed e o ritmo das surpresas;
  - como disparar e encerrar incidentes;
  - como fazer os avisos chegarem avançando o relógio (ex.: o aluguel inicial de 7 dias, avançar 6 dias);
  - a observação sobre as seeds (74 bugs).
- Swagger: tag "Notificações"; "Ferramentas de teste" com as rotas de incidente; o 503 documentado nas rotas que cobram; `openapi.json` atualizado.

## 10. Critério de pronto

- O `qa_user` e uma conta do cadastro funcionam 100% conforme a documentação, com e sem incidente sob comando.
- Cada um dos 12 bugs é reproduzível pelo `resilience_bug_user` e tem teste interno ligado e desligado, inclusive com `BUGS_ENABLED=false`.
- Os bugs das Etapas 1 a 6 continuam iguais para os seus usuários.
- Um incidente numa sessão não afeta outra sessão aberta ao mesmo tempo (teste interno).
- A mesma seed gera a mesma agenda de surpresas (teste interno).
- `check:bundle` limpo, Swagger completo, `openapi:check` passa, `docker compose up` sobe do zero, smoke OK.
- **No navegador**, sem erros de JavaScript, no desktop e num viewport de celular (390×844):
  - notificação chegando ao vivo depois de pagar um pedido;
  - aviso de aluguel ao avançar o relógio;
  - sino: marcar uma e marcar todas;
  - os cinco incidentes sob comando no meio de um checkout preenchido;
  - volta automática;
  - queda de conexão no "Pagar" seguida de "Tentar de novo", com um pedido só;
  - aviso de manutenção com faixa e toast;
  - uma surpresa no `unstable_user`.

## 11. Deixado para o construtor

- Esquema das tabelas (notificações, incidentes).
- Visual do sino, do painel, dos toasts e dos avisos de incidente.
- Textos exatos, desde que escritos na documentação antes.
- Forma de levar o evento de "relógio avançou" até o canal (pode ser chamar o cálculo direto no controller do relógio).

## 12. Decisões do construtor depois da checagem

Escolhas do construtor (o Matheus delegou), registradas para conferência:
- Queda de conexão vira erro de rede de verdade: o nginx troca o 502 de upstream por `return 444`. Uma API parada de verdade também aparece como erro de rede, e não como 502.
- Repetição do checkout com a mesma chave: 200 e o mesmo pedido, como na Etapa 3.
- `pagamento_fora` vale pela rota: as 7 rotas de pagamento listadas na seção 5.3, qualquer que seja o corpo.
- Cobranças da assinatura pelo relógio esperam o fim do incidente. Os avisos por data não são calculados com o site fora do ar.
- Os resets não tocam em incidentes nem na agenda de surpresas.
- O canal não conta como atividade e se fecha sozinho quando a sessão acaba.
