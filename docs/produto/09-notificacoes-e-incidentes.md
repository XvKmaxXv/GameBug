# Notificações e incidentes

Esta página define as notificações em tempo real (sino e toasts), os incidentes (quedas, manutenção, lentidão) e o comportamento esperado do site durante e depois de cada um. As rotas de notificação exigem login: sem sessão, a API responde **401**. Visitantes (sem login) nunca são afetados por incidentes.

Há **dois relógios**:

- os avisos do produto (aluguel, assinatura, promoção) seguem o **relógio da sessão**, como o resto das regras de data;
- os incidentes duram **segundos de hora real**, porque simulam uma queda de verdade. Avançar o relógio de teste não encerra nem adianta um incidente.

## Notificações

Cada notificação tem `id`, `tipo`, `titulo`, `mensagem`, `link` (caminho do site ou null), `criada_em` (relógio da sessão) e `lida`.

| Tipo                    | Quando                                                                         | Título                             | Mensagem                                                         | Link                       |
| ----------------------- | ------------------------------------------------------------------------------ | ---------------------------------- | ---------------------------------------------------------------- | -------------------------- |
| `pedido_confirmado`     | Pedido pago (cartão aprovado ou Pix confirmado)                                | "Pedido GB-XXXX confirmado"        | "Seu pagamento foi aprovado."                                    | `/pedidos/{id}`            |
| `aluguel_vencendo`      | Faltam 24 horas ou menos para o vencimento de um aluguel ativo                 | "Seu aluguel vence amanhã"         | "O aluguel de <jogo> vence em DD/MM/AAAA às HH:MM."              | `/biblioteca?aba=alugados` |
| `aluguel_vencido`       | O aluguel venceu sem renovação                                                 | "Seu aluguel terminou"             | "O aluguel de <jogo> terminou. Renove para continuar jogando."   | `/biblioteca?aba=alugados` |
| `teste_terminando`      | Faltam 24 horas ou menos para o fim do teste grátis, sem cancelamento          | "Seu teste grátis termina amanhã"  | "A primeira cobrança do plano <plano> será em DD/MM/AAAA."       | `/assinatura`              |
| `cobranca_aprovada`     | Cobrança da assinatura aprovada (assinatura, renovação, upgrade, pendência)    | "Cobrança da assinatura aprovada"  | "<Descrição> — plano <plano>: R$ X."                             | `/assinatura`              |
| `cobranca_recusada`     | Cobrança da assinatura recusada                                                | "Pagamento da assinatura recusado" | "Atualize o pagamento para manter o acesso aos jogos do plano."  | `/assinatura`              |
| `promocao_terminando`   | Faltam 24 horas ou menos para acabar a promoção de um jogo da lista de desejos | "Promoção termina amanhã"          | "<jogo>, da sua lista de desejos, está por R$ X até DD/MM/AAAA." | `/jogos/{slug}`            |
| `manutencao_programada` | Aviso de manutenção (veja "Incidentes")                                        | "Manutenção programada"            | "O site entra em manutenção em N segundos."                      | nenhum                     |
| `manutencao_concluida`  | Fim da manutenção                                                              | "Manutenção concluída"             | "Tudo funcionando de novo."                                      | nenhum                     |

Datas em "DD/MM/AAAA" e horas em "HH:MM", horário de Brasília. Valores em reais (R$ 9,90).

### Regras

- Cada aviso por data sai **uma vez** por sessão e por objeto:
  - por aluguel e vencimento: uma renovação gera um novo aviso para o novo vencimento;
  - por teste grátis;
  - por jogo e promoção.
- **Avanço grande:** se o relógio pula o aviso e o vencimento, sai só o `aluguel_vencido`, sem o `aluguel_vencendo`. Vale também para a promoção: promoção já acabada não gera aviso.
- **Quando os avisos por data são calculados:** ao listar as notificações, a cada 5 segundos (hora real) enquanto o canal em tempo real está aberto e logo depois de um avanço do relógio. Avançar 6 dias faz o aviso "Seu aluguel vence amanhã" chegar em segundos.
- Os avisos de evento (pedido pago, cobrança, manutenção) são gravados e empurrados na hora.
- **Preferência "Avisos de aluguel e assinatura"** desligada: não saem `aluguel_vencendo`, `aluguel_vencido`, `teste_terminando`, `cobranca_aprovada` nem `cobranca_recusada`. As outras saem sempre.
- **Preferência "Receber ofertas por e-mail"** ligada: só para contas do cadastro, o `promocao_terminando` também chega por e-mail.
- **E-mail de aviso:** contas do cadastro com "Avisos" ligada recebem também por e-mail o `aluguel_vencendo` e o `teste_terminando`. Usuários de teste não têm e-mail. Os e-mails estão em [Caixa de e-mail](03-caixa-de-email).
- **Ordem:** da mais nova para a mais antiga (`criada_em` e, no empate, a ordem de criação).
- **Ao vivo:** cada notificação nova vai pelo canal em tempo real para todas as abas abertas da sessão.
- O reset da caixa de areia (`POST /api/test/reset`) apaga as notificações. Aluguéis e assinatura voltam ao estado inicial, e os avisos são calculados de novo a partir dele. A sequência das notificações (o `id:` dos eventos do canal) não recomeça: as novas continuam a partir da última. Voltar o relógio **não** apaga notificações: os avisos já dados não se repetem. A "Manutenção concluída" de uma manutenção que já tinha acabado também não volta depois do reset; ela só sai para a manutenção que chegou a valer (não sai para a encerrada ainda no aviso nem para a surpresa pulada por um comando em andamento).

## Sino e toasts (tela)

### Sino

No cabeçalho (desktop e menu do celular), para quem está logado:

- botão "Notificações", com o contador de não lidas (até "9+"). Sem não lidas, não há contador;
- abre um painel com as **20** mais novas. Cada uma mostra título, mensagem e "há N minutos" (pelo relógio da sessão). As não lidas ficam destacadas;
- clicar numa notificação marca como lida e, se ela tem link, navega até ele;
- "Marcar todas como lidas" zera o contador;
- painel vazio: "Nenhuma notificação por enquanto.";
- Esc ou clique fora fecha o painel, e o foco volta ao sino. Esc dentro de outro diálogo (o do cancelamento, por exemplo) não fecha o painel;
- a cada abertura, o painel relê a sessão (`GET /api/auth/me`), para o "há N minutos" seguir o relógio da sessão mesmo depois de um avanço pela API.

### Toasts

- Cada notificação que chega ao vivo aparece como toast no canto inferior direito, com título e mensagem.
- Some sozinho em **6 segundos**. O botão "Fechar" tira antes.
- No máximo **3** ao mesmo tempo: o mais antigo sai primeiro.
- Os toasts ficam numa região `aria-live="polite"` (manutenção: `assertive`). O contador do sino tem texto acessível (por exemplo, "3 não lidas").
- Ao reconectar o canal, a tela não repete toasts de notificações que já mostrou. As que nasceram com o canal fechado viram toast na volta.
- Notificações que chegam pela listagem (ao abrir a página) não viram toast.

### Canal na tela

- Abre ao logar e fecha ao sair.
- Quando cai, o navegador reconecta sozinho. A cada reconexão, a tela relista as notificações, para o contador ficar certo.
- Se a reconexão é recusada (503 ou 401), a tela espera 5 s, confere a sessão (`GET /api/auth/me`) e reabre o canal. Por isso uma página parada, sem nenhum clique:
  - percebe o "fora do ar" em cerca de **8 a 12 s** e mostra o aviso de página inteira;
  - com a sessão expirada, vai para `/login?expirou=1` em cerca de **10 s**.

## Incidentes

| Tipo             | O que acontece na sessão                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `fora_do_ar`     | Toda rota da API responde **503** "O GameBug está fora do ar no momento. Tente de novo em instantes.", com `Retry-After` (segundos que faltam, arredondado para cima, mínimo 1). O canal em tempo real é encerrado e recusa reconexão com 503                                                                                                                                                                                                          |
| `pagamento_fora` | Só as rotas de pagamento respondem **503** "O pagamento está indisponível no momento. Tente de novo em instantes.", com `Retry-After`: `POST /api/checkout`, `POST /api/orders/{id}/pix/confirm`, `POST /api/subscription`, `PATCH /api/subscription`, `PUT /api/subscription/card`, `POST /api/subscription/retry` e `POST /api/rentals/{id}/renew`. Vale pela rota, qualquer que seja o corpo (inclusive teste grátis e downgrade). O resto funciona |
| `manutencao`     | Primeiro o **aviso**: notificação `manutencao_programada` e evento ao vivo, `aviso_segundos` antes. Depois, durante `segundos`, toda rota responde **503** "Estamos em manutenção. Voltamos em instantes.", com `Retry-After`. No fim, notificação `manutencao_concluida`                                                                                                                                                                              |
| `lentidao`       | Toda rota da API demora `atraso_ms` a mais para responder (padrão 3000 ms), inclusive as respostas de erro                                                                                                                                                                                                                                                                                                                                             |
| `queda_conexao`  | A **próxima** ação que altera dados (`POST`, `PUT`, `PATCH` ou `DELETE`) dentro do prazo é **processada pelo servidor**, mas a conexão cai antes da resposta: o navegador recebe um erro de rede. Depois disso, o incidente acaba. Se nenhuma ação acontecer no prazo, acaba sem efeito. Rotas de autenticação (`/api/auth/...`) não sofrem a queda de conexão                                                                                         |

### O que nunca é afetado

Nem no `fora_do_ar`, nem na `manutencao`:

- `/api/test/*` (a suíte sempre consegue encerrar o incidente);
- `/api/health`;
- a documentação da API (`/api/docs`, `/api/redoc`, `/api/openapi.json`);
- `POST /api/auth/login`;
- visitantes sem login;
- outras sessões.

### Regras

- Uma sessão tem **no máximo um incidente em andamento**. A manutenção avisada conta como em andamento desde o aviso.
- O 503 é Problem Details, com `title` "Serviço indisponível", o cabeçalho `Retry-After` e o campo extra `motivo` (`fora_do_ar`, `manutencao` ou `pagamento_fora`). A tela decide pelo `motivo`, nunca pelo texto.
- Durante `fora_do_ar` e `manutencao`, a renovação do token também responde 503, mas **não derruba a sessão**: quando o serviço volta, a sessão continua válida. A inatividade da sessão segue contando, como num site real.
- **Ação que nunca chegou não tem efeito:** uma ação respondida com 503 não altera nada. O carrinho, os pedidos, a assinatura e os aluguéis continuam como estavam.
- **Carrinho preservado:** o carrinho (e o cupom) continua o mesmo depois de `fora_do_ar` ou `manutencao`.
- **Queda de conexão no checkout:** o pedido é criado. Repetir o `POST /api/checkout` com a **mesma** `Idempotency-Key` devolve o **mesmo** pedido (**200**, regra de [Carrinho e compra](05-carrinho-e-compra)), sem cobrar de novo.
- **Como a queda chega ao navegador:** a API fecha a conexão sem responder, e o nginx também fecha a conexão do navegador sem responder. Para o navegador e para um cliente HTTP, é um erro de rede, sem status. No servidor de desenvolvimento do Vite, chega como 502; a tela trata os dois casos igual. Uma API parada de verdade também aparece como erro de rede.
- **Cobranças pelo relógio durante incidente:** renovações e o fim do teste grátis (calculados na leitura) **esperam** enquanto houver `fora_do_ar`, `manutencao` em andamento ou `pagamento_fora`. Quando o incidente acaba, a próxima leitura faz as cobranças com as mesmas datas de antes. Os avisos por data também não são calculados durante `fora_do_ar` e `manutencao`.
- **Reset:** `POST /api/test/reset` e `POST /api/test/clock/reset` **não mexem** em incidentes nem na agenda de surpresas.
- **Canal e inatividade:** abrir o canal conta como uma requisição (marca atividade uma vez). O canal aberto **não** mantém a sessão viva: a cada 5 s ele confere se a sessão continua válida (sem marcar atividade) e se fecha quando ela foi revogada, venceu a inatividade ou a duração máxima. O token de acesso vencer com o canal aberto não fecha o canal.
- **Evento ao vivo:** o canal manda `incidente` ao começar e ao acabar cada incidente, quando o canal está aberto. No `fora_do_ar`, o canal cai, e a volta se percebe na reconexão.
- **Limite de requisições do site publicado:** o efeito do incidente vem **antes** do limite de requisições por IP. Uma requisição respondida com 503 pelo incidente não conta no limite. Na `lentidao`, o 429 do limite chega depois do atraso. Rodando localmente, o limite fica desligado.

### Incidentes sob comando

Disponíveis a qualquer sessão (o incidente não é bug). Detalhes e exemplos no [guia de teste](90-guia-de-teste).

| Rota                                  | O que faz                                                                                                                                   |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/test/incident`             | Dispara um incidente na sessão. Corpo: `{ tipo, segundos?, aviso_segundos?, atraso_ms? }`. Responde **201** com o incidente                 |
| `GET /api/test/incident`              | `{ atual, proximos }`: o incidente em andamento (ou null) e os próximos agendados da sessão (surpresas)                                     |
| `DELETE /api/test/incident`           | Encerra o incidente em andamento (inclusive uma manutenção ainda no aviso). **204**, também sem incidente. Não cancela as surpresas futuras |
| `DELETE /api/test/incident/surpresas` | Cancela as surpresas futuras da sessão. **204**                                                                                             |

| Campo            | Regra                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------ |
| `tipo`           | Obrigatório: `fora_do_ar`, `pagamento_fora`, `manutencao`, `lentidao` ou `queda_conexao`         |
| `segundos`       | Duração, de 1 a 600. Padrão: 30. Na manutenção, é a duração da manutenção em si, depois do aviso |
| `aviso_segundos` | Só na manutenção, de 0 a 300. Padrão: 30                                                         |
| `atraso_ms`      | Só na lentidão, de 500 a 10000. Padrão: 3000                                                     |

- Campo fora da regra, ou campo que não vale para o tipo → **422**, com o `campo` no erro.
- Já há incidente em andamento → **409** "Já existe um incidente em andamento nesta sessão.".

Incidente na resposta: `id`, `tipo`, `origem` (`comando` ou `surpresa`), `aviso_em` (só manutenção, ou null), `inicio`, `fim` (hora real, ISO), `atraso_ms` (ou null) e `status` (`agendado`, `avisado`, `em_andamento` ou `encerrado`).

### Incidentes de surpresa

- Valem só para o **`unstable_user`** e o **`chaos_user`**. Nunca no `qa_user`, numa conta do cadastro ou nos outros usuários fixos.
- A agenda das 2 horas da sessão é sorteada no login pela seed: a mesma seed gera sempre a mesma agenda.
- **Tipo:** sorteado entre os cinco. Manutenção avisa 15 s antes; lentidão tem atraso de 2000 a 5000 ms; na queda de conexão, o prazo é a duração.
- **Conflito:** se a hora de uma surpresa chega com um incidente sob comando em andamento, essa surpresa é pulada.
- A agenda aparece em `GET /api/test/incident` (`proximos`) e pode ser cancelada com `DELETE /api/test/incident/surpresas`. O ritmo está no [guia de teste](90-guia-de-teste).

## O site durante os incidentes (tela)

### Fora do ar e manutenção

- Ao receber um 503 com essas mensagens, a tela mostra, **por cima da página atual**, um aviso de página inteira, com `role="alert"`:
  - "O GameBug está fora do ar" ou "Estamos em manutenção";
  - a mensagem da API;
  - "Tentaremos de novo em N s";
  - o botão "Tentar de novo".
- A página de baixo **não é desmontada**: formulário preenchido, carrinho e posição continuam.
- A tela tenta de novo sozinha (`GET /api/auth/me`), no tempo do `Retry-After` (mínimo 2 s e máximo 10 s), até voltar.
- Ao voltar, o aviso some, a tela recarrega os dados da página e aparece o toast "Conexão restabelecida.".
- Durante o aviso, o resto da tela fica inerte (`inert`), e o foco vai para o botão "Tentar de novo".

### Pagamento fora

- O checkout, a assinatura e a renovação mostram a mensagem da API, num alerta perto do botão, com "Tentar de novo".
- O carrinho e o formulário continuam preenchidos.
- Nenhum pedido é criado.

### Lentidão

- Botões de ação continuam com "Processando..." e desativados, como já são.
- Se uma ação da tela passa de **5 s** sem resposta, aparece embaixo do botão "Isso está demorando mais que o normal.".

### Queda de conexão

- Num erro de rede, a tela mostra "Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.", com "Tentar de novo".
- No **checkout**, "Tentar de novo" repete com a **mesma** `Idempotency-Key`: o pedido já criado é mostrado, sem duplicar.
- **Ações que não são de pagamento** (carrinho, lista de desejos, perfil...) mostram o mesmo erro. Ao tentar de novo, a tela relê os dados antes, para não repetir uma ação que já foi gravada (por exemplo, adicionar duas vezes o mesmo jogo ao carrinho).

### Manutenção avisada

- O aviso chega como toast assertivo e no sino.
- Uma faixa fixa no topo mostra "Manutenção em N s", até a manutenção começar.

## API de notificações

Tag "Notificações" no Swagger.

| Rota                                | O que faz                                                                                        |
| ----------------------------------- | ------------------------------------------------------------------------------------------------ |
| `GET /api/notifications`            | `{ itens, nao_lidas }`: as **50** mais novas da sessão, já com os avisos por data calculados     |
| `POST /api/notifications/{id}/read` | Marca como lida. **204**. De outra sessão ou inexistente → **404** "Notificação não encontrada." |
| `POST /api/notifications/read-all`  | Marca todas como lidas. **204**                                                                  |
| `GET /api/notifications/stream`     | `text/event-stream`                                                                              |

- `id` que não é UUID → **404**, como inexistente. Sem login → **401**.
- O canal aceita o cookie de login e também `Authorization: Bearer` (para API pura, sem navegador).
- **Eventos do canal:**
  - `notificacao`: os dados de uma notificação. O campo `id:` do evento é a sequência da notificação na sessão;
  - `incidente`: `{ status, tipo, aviso_em, inicio, fim }`, sem `origem`;
  - um comentário de vida (`: ping`) a cada 15 s.
- **Reconexão:** com o cabeçalho `Last-Event-ID`, o canal reenvia, em ordem, as notificações criadas depois dele.

## Localizadores

Com `data-testid`: `header-notificacoes` (botão do sino), `notificacoes-contador`, `notificacoes-painel`, `notificacao-item` e `notificacoes-marcar-todas`. Os toasts (região viva e texto), o aviso de fora do ar e de manutenção, a faixa de manutenção e os alertas de pagamento e de conexão não têm `data-testid`.

## Estado inicial

- Nenhuma notificação, nenhum incidente sob comando.
- Os aluguéis iniciais e a assinatura inicial seguem como estão: os avisos aparecem quando o relógio chega neles.
- `unstable_user` e `chaos_user`: agenda de surpresas gerada no login.

## Critérios de aceite

- **Dado** um pedido pago com cartão aprovado, **quando** a tela está aberta, **então** chega ao vivo um toast "Pedido GB-XXXX confirmado" e o sino mostra 1 não lida.
- **Dado** o aluguel inicial de 7 dias com 2 dias restantes, **quando** avanço o relógio 1 dia e algumas horas, **então** chega "Seu aluguel vence amanhã", uma só vez, mesmo listando de novo.
- **Dado** o mesmo aluguel, **quando** avanço o relógio 30 dias de uma vez, **então** só chega "Seu aluguel terminou", sem "vence amanhã".
- **Dado** aluguel avisado, **quando** renovo, **então** o novo vencimento gera um novo aviso quando chegar a hora.
- **Dado** "Avisos de aluguel e assinatura" desligada, **quando** os avisos por data ou de cobrança deveriam sair, **então** nenhum sai; "Pedido confirmado" sai.
- **Dado** uma conta do cadastro com "Avisos" ligada, **quando** sai o `aluguel_vencendo`, **então** o e-mail "Seu aluguel de <jogo> vence amanhã" chega à caixa dela.
- **Dado** uma notificação não lida, **quando** clico nela, **então** ela vira lida, o contador diminui e, se tem link, navego até ele; ao recarregar, continua lida.
- **Dado** 12 não lidas, **quando** olho o sino, **então** o contador mostra "9+"; com "Marcar todas como lidas", ele some.
- **Dado** nenhuma notificação, **quando** abro o painel, **então** vejo "Nenhuma notificação por enquanto.".
- **Dado** 4 notificações chegando ao vivo em sequência, **quando** olho a tela, **então** há no máximo 3 toasts, e cada um some em 6 s.
- **Dado** o canal que caiu e reconectou, **quando** volta, **então** nenhum toast repetido aparece.
- **Dado** o `Last-Event-ID` da notificação de sequência 1, **quando** reconecto o canal depois de 2 novas, **então** recebo só as de sequência 2 e 3, em ordem.
- **Dado** `fora_do_ar`, **quando** chamo qualquer rota com login, **então** recebo 503 com a mensagem fixa, `Retry-After` e `motivo: "fora_do_ar"`; `/api/health` e `/api/test/*` respondem normalmente.
- **Dado** `fora_do_ar` numa sessão, **quando** outra sessão do mesmo usuário lista o carrinho, **então** recebe 200; um visitante lista `/api/games` com 200.
- **Dado** `fora_do_ar` e o carrinho com itens, **quando** o incidente acaba, **então** o carrinho está igual.
- **Dado** `fora_do_ar` em andamento, **quando** a sessão continua válida, **então** depois do fim ela não pede novo login.
- **Dado** `pagamento_fora`, **quando** faço o checkout, **então** recebo 503 com a mensagem do pagamento, nenhum pedido é criado e o carrinho fica igual; `GET /api/games` responde 200.
- **Dado** `manutencao` com 30 s de aviso, **quando** o incidente é disparado, **então** chega "Manutenção programada" e, depois do aviso, as rotas respondem 503 por `segundos`; no fim chega "Manutenção concluída".
- **Dado** `lentidao` de 3000 ms, **quando** chamo qualquer rota, **então** a resposta, inclusive de erro, demora pelo menos 3 s.
- **Dado** `queda_conexao` e um checkout com cartão aprovado, **quando** envio, **então** recebo erro de rede; repetindo com a mesma `Idempotency-Key`, recebo 200 com o mesmo pedido, e `GET /api/orders` tem só 1 pedido novo.
- **Dado** `queda_conexao` sem nenhuma ação dentro do prazo, **quando** o prazo passa, **então** o incidente acaba sem efeito.
- **Dado** um incidente em andamento, **quando** disparo outro, **então** recebo 409 "Já existe um incidente em andamento nesta sessão.".
- **Dado** `tipo: "fora_do_ar"` com `atraso_ms`, `segundos: 0` ou 601, `aviso_segundos` 301 ou campo desconhecido, **quando** disparo, **então** recebo 422 com o campo do erro.
- **Dado** um incidente em andamento, **quando** chamo `DELETE /api/test/incident`, **então** recebo 204 e o site volta; sem incidente, também 204.
- **Dado** o `fora_do_ar` na tela com o checkout preenchido, **quando** o 503 chega, **então** o aviso aparece por cima, o formulário continua preenchido, e o site volta sozinho com o toast "Conexão restabelecida.".
- **Dado** a sessão dentro de um incidente, **quando** chamo `POST /api/test/reset`, **então** o incidente continua.
- **Dado** a notificação de outra sessão ou um `id` que não é UUID, **quando** marco como lida, **então** recebo 404 "Notificação não encontrada.".
- **Dado** o `qa_user`, **quando** uso o site sem incidente, **então** nenhuma surpresa acontece.
