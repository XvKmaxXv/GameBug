# GameBug — Etapa 5: Assinatura
## Documento de design

> Complementa o design geral (`2026-11-28-site-jogos-qa-design.md`) e os das Etapas 1 a 4, que continuam valendo. Registra as decisões de 2026-12-06. Onde houver divergência, vale este.

---

## 1. Intenção e porquê

A Etapa 5 entrega a **assinatura**: assinar o plano Básico ou o Premium, com ou sem teste grátis, e jogar os jogos do plano enquanto a assinatura estiver em dia. Ela se **renova sozinha todo mês** no cartão salvo. A assinatura também permite upgrade, downgrade, cancelamento e reativação, tem um histórico de cobranças e lida com uma cobrança recusada.

É a área da **cobrança recorrente**. Ela existe para treinar o que mais quebra em sistemas de assinatura reais: o cálculo proporcional do upgrade, a data da próxima cobrança (dia 31, fevereiro), o fim do teste grátis, a renovação recusada e o acesso que deveria (ou não) continuar depois de cancelar. Também treina os cruzamentos com compra e aluguel. Tudo é testável sem esperar, pelo relógio da sessão.

O Matheus escolheu a renovação mensal automática e delegou o resto ao construtor ("tem liberdade criativa"). As regras abaixo são escolhas do construtor.

## 2. Objetivos, não objetivos e anti-objetivos

**Objetivos**
- Tela `/assinatura` com o comparativo dos planos, a assinatura atual, as ações e o histórico de cobranças.
- Assinar com cartão (sem Pix), com teste grátis de 7 dias uma vez por caixa de areia.
- Renovação mensal automática pelo relógio, com cobrança aprovada ou recusada e o status `pendente`.
- Upgrade imediato com cobrança proporcional; downgrade agendado para a próxima cobrança.
- Cancelamento com acesso até o fim do período e reativação antes do fim.
- Trocar o cartão salvo, que também paga uma cobrança pendente.
- Acesso aos jogos do plano: "Jogar", aba "Do plano" na biblioteca, selo no detalhe do jogo.
- Cruzamentos com compra e aluguel (seção 5.9).
- Os 12 bugs da seção 7, cada um reproduzível e com teste interno ligado e desligado.
- Documentação oficial (`docs/produto/07-assinatura.md`) antes do código, mais o guia de teste e o Swagger atualizados.

**Não objetivos**
- Pix ou boleto na assinatura (cobrança recorrente só no cartão).
- Planos anuais, cupons de assinatura e desconto de assinante na compra.
- E-mails e avisos de cobrança (Etapa 7, junto com as notificações).
- Reembolso de qualquer tipo (documentado como regra).
- A biblioteca completa da Etapa 6 (filtros, "Jogar" de verdade).
- As pendências das revisões das Etapas 0 a 4 (ficam para a etapa de polimento).

**Anti-objetivos**
- Um bug que aparece para o `qa_user`, para uma conta do cadastro ou com `BUGS_ENABLED=false`.
- Cobrar duas vezes o mesmo ciclo (clique duplo, duas leituras simultâneas que processam a mesma renovação).
- Datas que variam com o fuso do navegador ou da máquina da API (tudo em horário de Brasília e pelo relógio da sessão).
- Acesso a um jogo do plano sem assinatura em dia, ou falta de acesso com ela em dia, para o `qa_user`.
- Uma renovação que depende de tarefa agendada ou da hora real.

## 3. Restrições

- Valem todas as regras do `CLAUDE.md` e das etapas anteriores (bugs só por `isActive` e `presentationId`, Problem Details com 422 na validação, Swagger com `openapi:check`, `check:bundle`, commits sem atribuição).
- Tudo da assinatura exige login (401 sem sessão), menos `GET /api/plans`. "Assinar" sem login leva a `/login?volta=/assinatura`.
- Tudo é da caixa de areia da sessão. O reset apaga assinatura e cobranças e devolve o direito ao teste grátis.
- Toda data usa o relógio do produto da sessão, em horário de Brasília (UTC−3 fixo), com as funções de dia de Brasília da Etapa 4 (`packages/shared/src/rental-dates.ts`).
- Dinheiro em centavos inteiros; a API devolve reais com 2 casas.

## 4. Abordagens consideradas (escolhas do construtor)

- **Assinatura com pagamento próprio, cartão salvo, cobranças processadas na leitura (escolhida).** A tela de assinatura tem o próprio formulário de cartão; o cartão fica salvo (só o final, a validade e a "marca" de resultado) para as renovações. Toda rota que depende da assinatura primeiro "alcança" o relógio: processa, em ordem, cada data de cobrança já passada, gravando as cobranças. Avançar 90 dias processa 3 renovações de uma vez, de forma reproduzível.
  - *Descartada:* assinatura como item do carrinho. O Pix não serve para recorrência, e misturar assinatura com compras confundiria cupom, upgrade e pedidos.
  - *Descartada:* tarefa agendada que cobra de tempos em tempos. Não combina com o relógio por sessão e deixaria os testes instáveis.
- **Ciclo por mês de calendário com dia âncora (escolhida).** A cobrança volta no mesmo dia do mês, como nos serviços reais; no mês sem esse dia, cai no último dia do mês, e o dia âncora original volta no mês seguinte (31/01 → 28/02 → 31/03). Rende os bugs de data mais conhecidos.
  - *Descartada:* ciclos de 30 dias. Mais simples, mas a data da cobrança "anda" e perde os casos de fim de mês.
- **Cobranças fora dos pedidos (escolhida).** As cobranças têm numeração própria (`AS-0001`) e não entram em `/pedidos` nem mudam o próximo `GB-XXXX`. Assim, os pedidos e o guia de teste das Etapas 3 e 4 continuam valendo sem mudança.

## 5. O produto (regras corretas)

### 5.1 Planos

| Plano | Id | Preço mensal | Jogos inclusos |
| --- | --- | --- | --- |
| Básico | `basico` | R$ 29,90 | os 10 jogos marcados "Básico" no catálogo |
| Premium | `premium` | R$ 49,90 | os 20 jogos marcados "Premium" (inclui todos os do Básico) |

- Os jogos de cada plano são os do campo `planos` do catálogo (Etapa 2), que deixa de ser só informativo.
- Teste grátis: **7 dias**, nos dois planos.

### 5.2 Datas: período, âncora e próxima cobrança

- Toda data da assinatura é um **dia de Brasília** (`AAAA-MM-DD`). As cobranças acontecem às **00:00** (Brasília) do dia de cobrança.
- **Dia âncora:** o dia do mês da primeira cobrança paga (no teste grátis, o dia do fim do teste). Ele não muda depois.
- **Próxima cobrança:** o dia âncora do mês seguinte; se o mês não tem esse dia, o **último dia** do mês. A âncora original vale de novo no mês seguinte.
  - Exemplo: assina em 31/01 → cobranças em 28/02 (29/02 em ano bissexto), 31/03, 30/04, 31/05...
  - Virada de ano: assina em 15/12 → próxima em 15/01 do ano seguinte.
- **Período atual:** do dia da última cobrança (ou do início) até a véspera da próxima cobrança, inclusive. `dias_no_periodo` = número de dias desse intervalo.
- **Dias restantes do período:** de hoje até a véspera da próxima cobrança, contando hoje (dias de calendário, sem horas).

### 5.3 Status

| Status | Quando | Acesso aos jogos do plano |
| --- | --- | --- |
| `teste` | No teste grátis, antes da primeira cobrança | Sim |
| `ativa` | Pagamento em dia | Sim |
| `cancelada` | Cancelada pelo usuário, ainda dentro do período pago (ou do teste) | Sim, até o fim do período |
| `pendente` | A cobrança da renovação foi recusada | **Não** |
| `encerrada` | Acabou: cancelamento chegou ao fim, ou pendência passou de 7 dias | Não |

- O status é **calculado e alcançado na leitura**, pelo relógio da sessão (seção 5.4).
- Por caixa de areia há no máximo **uma** assinatura não encerrada. As encerradas ficam no histórico (`GET /api/subscription` mostra a mais recente).

### 5.4 Renovação automática (o "alcance")

Toda rota que lê ou depende da assinatura (as rotas da assinatura, a biblioteca, "Jogar", o detalhe do jogo, o carrinho com aluguel e o checkout) primeiro processa as datas de cobrança que já chegaram, **em ordem**, uma por vez:

- `teste` ou `ativa` com a data de cobrança chegada → cobra o plano no cartão salvo:
  - Se havia downgrade agendado, ele vale **nesta data, antes da cobrança**: o plano passa a ser o Básico e a cobrança é pelo preço do Básico, seja ela aprovada ou recusada.
  - **aprovada:** status `ativa`, novo período (do dia da cobrança à véspera da próxima).
  - **recusada:** status `pendente` desde aquele dia, com o motivo; o período não avança. O plano da pendência é o do ciclo cobrado (o Básico, se havia downgrade).
- `cancelada` com o fim do período chegado → `encerrada`, sem cobrança.
- `pendente` há **7 dias** (às 00:00 do 7º dia depois da recusa) → `encerrada`.
- Cada cobrança processada fica no histórico com a data em que aconteceu (00:00 do dia de cobrança), não a hora da leitura.
- O processamento trava a linha da assinatura: duas leituras simultâneas não cobram o mesmo ciclo duas vezes.

### 5.5 Cartão e cartões mágicos

- O formulário de cartão é o do checkout (número com máscara e Luhn, nome, validade `MM/AA`, CVV), **sem parcelas**. Erros iguais aos do checkout (422 com `errors[]` e as mesmas mensagens).
- Cartão vencido (validade antes do mês atual do relógio) → **422** "Cartão vencido.".
- Resultado pelo número (os do checkout, mais um novo):

| Número | Ao assinar, trocar o cartão ou fazer upgrade | Nas renovações |
| --- | --- | --- |
| `4111 1111 1111 1111` e qualquer outro válido | Aprovado | Aprovada |
| `4000 0000 0000 0002` | Recusado: "Pagamento recusado pelo emissor." (**402**) | — |
| `4000 0000 0000 9995` | Recusado: "Saldo insuficiente." (**402**) | — |
| `4000 0000 0000 0341` (novo) | Aprovado | **Recusada**: "Pagamento recusado pelo emissor." |

- **"Nas renovações"** inclui toda cobrança no **cartão salvo**: a renovação automática e o "Pagar agora". Com o `…0341` salvo, a pendência só sai trocando o cartão.
- **Histórico:** cobranças no cartão salvo (renovação e "Pagar agora") ficam no histórico, aprovadas ou recusadas. Cobranças com um cartão digitado na hora (assinar, upgrade, trocar o cartão pagando a pendência) só entram no histórico se aprovadas; recusadas, respondem 402 e não deixam rastro.

- Na renovação, o cartão salvo **vencido** naquela data também recusa: "Cartão vencido.".
- No teste grátis, o cartão é **verificado** (os de recusa dão 402 e nada é criado), mas não é cobrado.
- A API guarda só o final (4 dígitos), a validade e o resultado das renovações, nunca o número inteiro nem o CVV.

### 5.6 Assinar

- Pela tela `/assinatura` (botões "Assinar" e "Começar teste grátis de 7 dias" em cada plano) ou `POST /api/subscription`.
- **Com teste grátis:** status `teste`, sem cobrança. O teste cobre o dia de hoje e os 6 seguintes; a primeira cobrança é às 00:00 do **dia de hoje + 7**.
  - Exemplo: começa o teste em 05/12 → teste até 11/12 → primeira cobrança em 12/12, e a âncora é 12.
  - O teste grátis vale **uma vez por caixa de areia** (o reset devolve), e só para quem **nunca assinou** nela: qualquer assinatura criada, com ou sem teste, gasta o direito. Pedir de novo → **409** "Você já usou o teste grátis.".
- **Sem teste grátis:** cobra o plano na hora. Aprovado → `ativa`, período de hoje até a véspera do mesmo dia do mês seguinte, âncora = dia de hoje. Recusado → 402 e nada é criado.
- Já tem assinatura não encerrada → **409** "Você já tem uma assinatura.".
- **201** com a assinatura (e a cobrança, quando houve).

### 5.7 Upgrade, downgrade e reativação do plano

`PATCH /api/subscription` com `{ plano }`:

- **Upgrade (Básico → Premium):**
  - em `ativa`: vale **na hora**. Cobra a diferença proporcional aos dias restantes do período: `(4990 − 2990) × dias_restantes ÷ dias_no_periodo`, arredondado ao centavo (meio centavo para cima). Exemplo: período de 30 dias, 10 restantes → R$ 6,67. A próxima cobrança e a âncora não mudam; a próxima cobrança já é do Premium. Upgrade recusado → 402 e nada muda.
  - em `teste`: vale na hora, sem cobrança; o fim do teste não muda.
- **Downgrade (Premium → Básico):**
  - em `ativa`: **agendado** para a próxima cobrança. Até lá continua Premium (acesso aos 20 jogos). A tela mostra "Muda para Básico em DD/MM/AAAA". Não há reembolso.
  - em `teste`: vale na hora.
- **Voltar ao plano atual com downgrade agendado** (Premium com mudança para Básico agendada, pedindo Premium): desfaz o agendamento, sem cobrança.
- Mesmo plano sem nada agendado → **409** "Você já está neste plano.".
- Em `pendente` → **409** "Pague a cobrança pendente antes de mudar de plano."; em `cancelada` → **409** "Reative a assinatura antes de mudar de plano.".
- **200** com a assinatura (e a cobrança do upgrade, quando houve).

### 5.8 Cancelar, reativar, trocar o cartão e pagar a pendência

- **Cancelar** (`DELETE /api/subscription`, botão "Cancelar assinatura" com diálogo de confirmação):
  - em `ativa` ou `teste`: status `cancelada`, com acesso até a véspera da próxima cobrança ("Acesso até DD/MM/AAAA"). Nada mais é cobrado. Um downgrade agendado é descartado.
  - em `pendente`: `encerrada` na hora.
  - já `cancelada` ou `encerrada` → **409** "Esta assinatura já foi cancelada.".
- **Reativar** (`POST /api/subscription/reactivate`): só em `cancelada`, antes do fim. Volta ao status anterior (`ativa` ou `teste`), com as mesmas datas, sem cobrança. Em outro status → **409** "Só uma assinatura cancelada pode ser reativada.".
- **Trocar o cartão** (`PUT /api/subscription/card`): em `teste`, `ativa`, `cancelada` ou `pendente`.
  - O cartão novo é verificado como ao assinar (402 nos de recusa; o cartão antigo continua).
  - Em `pendente`, trocar o cartão **paga a pendência na hora** com o cartão novo: aprovado → `ativa`, com o período do ciclo que estava pendente (mesma âncora, mesma próxima cobrança, cobrança pelo preço cheio do plano). Recusado → 402, continua `pendente` e o cartão não é trocado.
  - `encerrada` → **409** "Esta assinatura terminou. Assine de novo.".
- **Pagar agora** (`POST /api/subscription/retry`): só em `pendente`, cobra de novo o cartão salvo (valem as regras "nas renovações" da seção 5.5). Aprovado → mesmo resultado da troca de cartão. Recusado → 402, continua `pendente`, e a cobrança recusada (`pendencia`) entra no histórico. Outro status → **409** "Não há cobrança pendente.".
- **Assinar de novo** depois de `encerrada`: permitido, como uma assinatura nova (sem teste grátis se já foi usado).

### 5.9 Acesso e cruzamentos com compra e aluguel

- **Acesso ("Jogar"):** o jogo abre se foi **comprado**, se tem **aluguel ativo** ou se está no **plano** de uma assinatura `teste`, `ativa` ou `cancelada` (dentro do período).
- **Sem acesso a um jogo de plano** (e sem compra nem aluguel ativo), a resposta é **403** com:
  - assinatura `pendente` que cobriria o jogo: "Sua assinatura está com pagamento pendente.";
  - jogo fora do plano atual (ex.: Premium com assinatura Básico): "Este jogo está no plano Premium.";
  - sem assinatura (ou `encerrada`): "Assine o plano Básico para jogar." (ou "Premium", o menor plano que inclui o jogo).
  - As mensagens de aluguel da Etapa 4 (agendado, expirado) têm prioridade quando o jogo foi alugado.
  - Jogo fora de qualquer plano, não comprado e nunca alugado: **404**, como na Etapa 4.
- **Alugar um jogo incluso no plano** com assinatura `teste`, `ativa` ou `cancelada` → **409** "Este jogo está incluso na sua assinatura.". Vale no carrinho, na renovação de aluguel e no checkout. Com `pendente`, pode alugar.
- **Comprar um jogo incluso no plano:** pode, pelo preço normal (a compra é permanente e a assinatura pode acabar). O detalhe mostra "Incluso na sua assinatura" ao lado do "Comprar".
- **Aluguel ativo de um jogo que passa a estar no plano** (assinou depois de alugar): o aluguel continua até vencer, sem reembolso. A renovação desse aluguel é recusada pela regra acima.
- **Downgrade ou fim da assinatura:** os jogos do plano perdem o acesso; os comprados e alugados continuam.
- **Jogo comprado que também está no plano:** continua em "Comprados" e também aparece em "Do plano".

### 5.10 Telas

**`/assinatura`** (link "Assinatura" no cabeçalho, para todos; sem login, o comparativo aparece e os botões levam ao login):
- **Comparativo:** dois cartões, Básico e Premium, com preço "R$ 29,90/mês", número de jogos inclusos, até 4 capas de exemplo e um link "Ver os jogos do plano" (para `/jogos?plano=basico`; o catálogo ganha esse filtro, seção 5.12). Botões: "Assinar" e "Começar teste grátis de 7 dias" (este some quando o teste já foi usado). O plano da assinatura atual mostra o selo **"Seu plano"**.
- **Formulário de cartão:** abre ao escolher assinar, com o resumo ("Premium — R$ 49,90/mês", ou "Teste grátis até DD/MM/AAAA, depois R$ 49,90/mês") e o botão "Confirmar assinatura".
- **Minha assinatura** (quando há uma não encerrada): plano, status em português ("Em teste grátis", "Ativa", "Cancelada", "Pagamento pendente"), "Próxima cobrança: R$ X em DD/MM/AAAA" (ou "Acesso até DD/MM/AAAA" na cancelada), cartão "final 1111", downgrade agendado quando houver. Ações conforme o status: "Mudar para Premium" (com o valor proporcional na confirmação), "Mudar para Básico", "Manter Premium", "Cancelar assinatura", "Reativar", "Trocar cartão", "Pagar agora". Pendente: aviso no topo "Não conseguimos cobrar a sua assinatura: <motivo>. Atualize o cartão até DD/MM/AAAA para não perder o acesso.".
- **Diálogo de cancelamento:** "Cancelar assinatura?" com "Você mantém o acesso até DD/MM/AAAA." e os botões "Cancelar assinatura" e "Voltar". Modal acessível (foco preso, Esc fecha, foco volta ao botão).
- **Histórico de cobranças:** tabela com número (`AS-0001`), data, descrição ("Assinatura Premium", "Renovação Básico", "Upgrade para Premium"), valor, cartão final e status ("Aprovada", "Recusada: <motivo>"). Vazia: "Nenhuma cobrança ainda.".

**Detalhe do jogo:** o texto informativo "Incluso no plano Básico/Premium" passa a ter um link para `/assinatura`. Com acesso pelo plano: selo "Incluso na sua assinatura" e botão "Jogar". O "Alugar" fica desativado com a dica "Este jogo está incluso na sua assinatura.".

**Biblioteca:** terceira aba **"Do plano"**: os jogos do plano com acesso, com "Jogar". Sem assinatura com acesso: "Você não tem uma assinatura ativa" e link para `/assinatura`. Com `pendente`: o aviso da pendência e a lista com "Jogar" desativado.

### 5.11 Estado inicial

- **Todos** os usuários de teste (inclusive o `subscription_bug_user`) e as contas do cadastro começam **sem assinatura** e com o teste grátis disponível, como diz o design geral. O reset volta a esse estado.
- A biblioteca inicial já dá dois cruzamentos prontos: **Noite sem Lua** (alugado e ativo) está no Básico e no Premium; **Arena de Gelo** (comprado) está só no Premium.

### 5.12 API

Tag nova **"Assinatura"**; "Biblioteca", "Catálogo" e "Carrinho e Checkout" ganham campos.

| Rota | O que faz |
| --- | --- |
| `GET /api/plans` | Sem login. Os 2 planos: `id`, `nome`, `preco`, `jogos_inclusos`, `teste_gratis_dias`. Com login, ganha `teste_gratis_disponivel` |
| `GET /api/subscription` | A assinatura atual (a não encerrada, ou a última encerrada) → 200. Nunca assinou → **404** "Você não tem assinatura." |
| `POST /api/subscription` | `{ plano, teste_gratis, cartao: { numero, nome, validade, cvv } }` → **201** `{ assinatura, cobranca }` (`cobranca` null no teste) |
| `PATCH /api/subscription` | `{ plano }` → **200** `{ assinatura, cobranca }` |
| `DELETE /api/subscription` | Cancela → **200** com a assinatura |
| `POST /api/subscription/reactivate` | Reativa → **200** com a assinatura |
| `PUT /api/subscription/card` | `{ cartao }` → **200** `{ assinatura, cobranca }` (`cobranca` só quando pagou a pendência) |
| `POST /api/subscription/retry` | Paga a pendência com o cartão salvo → **200** `{ assinatura, cobranca }` |
| `GET /api/subscription/charges` | Cobranças da caixa de areia, da mais nova para a mais antiga |
| `GET /api/library` | Ganha `do_plano`: os jogos do plano (`jogo_id`, `slug`, `nome`) e `acesso` (`true`/`false`) |
| `GET /api/games/{id}` | Com login, ganha `incluso_na_assinatura` (`true` quando a assinatura dá acesso ao jogo) |
| `GET /api/games` | Ganha o filtro `plano=basico|premium` |

- **Assinatura na resposta:** `id`, `plano`, `status`, `iniciada_em`, `teste_ate` (último dia do teste, ou null), `periodo_inicio`, `periodo_fim` (último dia do período atual), `proxima_cobranca` (`{ data, valor, plano }` ou null quando cancelada, pendente ou encerrada), `dia_ancora`, `acesso_ate` (último dia com acesso, só na cancelada), `downgrade_para` (`"basico"` ou null), `pendente_desde` e `motivo_recusa` (só na pendente), `encerrada_em`, `cartao` (`{ final, validade }`).
- **`hoje`:** `GET /api/plans` (com login) e a assinatura na resposta trazem `hoje`, o dia de Brasília do relógio da sessão (`AAAA-MM-DD`). A tela usa esse dia no resumo do teste grátis e no valor proporcional do upgrade.
- **Cobrança na resposta:** `id`, `numero` (`AS-0001`, sequencial na caixa de areia), `data`, `tipo` (`assinatura`, `renovacao`, `upgrade`, `pendencia`), `plano`, `valor`, `status` (`aprovada`, `recusada`), `motivo` (na recusada), `cartao_final`.
- Validação → **422**: `plano` fora de `basico`/`premium`, `teste_gratis` não booleano, cartão com formato inválido (mesmas regras do checkout).
- Pagamento recusado → **402** com o motivo, como no checkout.

### 5.13 Casos de borda (decisões do construtor)

- **Avançar muitos meses de uma vez** processa todas as renovações em ordem; o histórico ganha uma cobrança por mês. Com o cartão `…0341`, a primeira renovação já recusa, e 7 dias depois a assinatura é `encerrada`.
- **Cartão que vence no meio:** salvo com validade `12/26`, a renovação de janeiro de 2027 recusa com "Cartão vencido.".
- **Upgrade no último dia do período:** `dias_restantes` = 1, cobra 1/`dias_no_periodo` da diferença (ex.: R$ 0,67 num período de 30 dias).
- **Teste grátis com upgrade e cancelamento:** cancelar no teste não cobra nada; o acesso vai até o último dia do teste.
- **Reativar com a data de cobrança já passada** é impossível: o alcance roda antes e a assinatura já estará `encerrada`.
- **Bugs das Etapas 3 e 4:** não mexem na assinatura. O `RNT_EXPIRADO_JOGA` continua só para aluguéis expirados (não dá acesso a jogos do plano).

## 6. Localizadores (registro interno)

| Tela | Classificação |
| --- | --- |
| `/assinatura`: comparativo, "Minha assinatura" e histórico | com `data-testid` |
| Formulário de cartão da assinatura | com `data-testid`, como o do checkout |
| Diálogo de cancelamento | sem `data-testid` (só rótulos e papéis: treino de modal) |
| Aba "Do plano" da biblioteca e o selo do detalhe | sem `data-testid`, como as outras abas |

## 7. Bugs da área

Todos de escopo `sessao`, no **pacote `subscription`** (os 12, para o `subscription_bug_user`) e no sorteio do `chaos_user`.

| Código interno | Tipo | O que acontece |
| --- | --- | --- |
| `SUB_UPGRADE_SEM_PROPORCIONAL` | cálculo (API) | O upgrade cobra a diferença cheia (R$ 20,00), sem proporcional aos dias restantes |
| `SUB_DOWNGRADE_IMEDIATO` | funcional (API) | O downgrade vale na hora: o assinante Premium perde os jogos Premium antes do fim do período que já pagou. A tela não mostra "Muda para Básico em..." |
| `SUB_TESTE_REPETIDO` | validação (API e frontend) | Depois de encerrar uma assinatura, o teste grátis é aceito de novo, e o botão "Começar teste grátis" continua na tela |
| `SUB_CANCELA_CORTA_ACESSO` | funcional (API) | Cancelar corta o acesso aos jogos do plano na hora, embora a assinatura diga "Acesso até DD/MM/AAAA" |
| `SUB_ANCORA_DERIVA` | data (API) | No mês sem o dia âncora, a cobrança cai no último dia, e a âncora passa a ser esse dia: 31/01 → 28/02 → 28/03 (deveria voltar a 31/03) |
| `SUB_TESTE_COBRA_CEDO` | data (API) | O teste grátis de 7 dias cobra no 7º dia (hoje + 6), um dia antes |
| `SUB_RECUSA_MANTEM_ACESSO` | funcional (API) | Com a renovação recusada (`pendente`), os jogos do plano continuam abrindo no "Jogar" |
| `SUB_ALUGA_JOGO_DO_PLANO` | funcional (API) | Deixa alugar e pagar um jogo incluso na assinatura ativa |
| `SUB_SELO_PLANO_TROCADO` | visual (frontend) | No comparativo, o selo "Seu plano" aparece no Básico para assinantes Premium (e vice-versa) |
| `SUB_DIALOGO_SEM_FOCO` | acessibilidade (frontend) | O diálogo de cancelamento não leva o foco para dentro, não prende o Tab, não fecha com Esc e não é anunciado como diálogo |
| `SUB_ASSINAR_LENTO` | desempenho (API e frontend) | `POST /api/subscription` demora 6 s e o botão "Confirmar assinatura" não mostra carregamento nem fica desativado: o segundo clique recebe 409 "Você já tem uma assinatura." |
| `SUB_VALOR_EM_CENTAVOS` | api | `GET /api/subscription` devolve `proxima_cobranca.valor` em centavos (`4990` em vez de `49.9`). A tela continua certa |

- Os de frontend (`SUB_TESTE_REPETIDO`, `SUB_SELO_PLANO_TROCADO`, `SUB_DIALOGO_SEM_FOCO`, `SUB_ASSINAR_LENTO`) ganham `presentationId` aleatórios. O lado da API de cada um consulta o mesmo código no servidor.
- O catálogo sorteável passa a ter **50 bugs** (38 + 12). As seeds documentadas mudam de sorteio de novo; o guia de teste avisa e o gabarito ganha seeds novas onde for preciso.
- O pacote `subscription` só tem bugs desta área.
- O gabarito (`apps/api/src/bugs/README.md`) documenta, para cada bug, como reproduzir (ex.: `SUB_ANCORA_DERIVA`: avançar o relógio até um dia 31, assinar sem teste, avançar 2 meses e ler `proxima_cobranca`).

## 8. Documentação

- `docs/produto/07-assinatura.md`, **antes do código**: as regras da seção 5, mensagens e critérios de aceite. Só o comportamento correto.
- `docs/produto/04-catalogo.md`: os planos deixam de ser informativos; o filtro `plano`.
- `docs/produto/06-aluguel.md`: alugar um jogo incluso na assinatura; "Jogar" com os jogos do plano.
- `docs/produto/90-guia-de-teste.md`: o que o `subscription_bug_user` cobre, o cartão mágico `…0341`, como usar o relógio para o fim do teste, a renovação, o dia 31 e a pendência, e a observação sobre as seeds (50 bugs).
- Swagger: tag "Assinatura" e os campos novos, com exemplos e todos os status; `openapi.json` atualizado.

## 9. Critério de pronto

- O `qa_user` e uma conta do cadastro funcionam 100% conforme a documentação.
- Cada um dos 12 bugs é reproduzível pelo `subscription_bug_user` e tem teste interno ligado e desligado (inclusive com `BUGS_ENABLED=false`).
- Os bugs das Etapas 3 e 4 continuam iguais para os seus usuários.
- O reset volta assinatura e cobranças ao estado inicial (sem assinatura, teste disponível).
- `check:bundle` limpo, Swagger completo, `openapi:check` passa, `docker compose up` sobe do zero, smoke OK.
- No navegador, sem erros de JavaScript: assinar com e sem teste, avançar o relógio até a primeira cobrança, upgrade com proporcional, downgrade agendado e "Manter Premium", cancelar e reativar, renovação recusada com o cartão `…0341`, trocar o cartão pagando a pendência, "Jogar" um jogo do plano com e sem acesso, aba "Do plano", tentativa de alugar um jogo do plano, reset.

## 10. Deixado para o construtor

- Esquema das tabelas (assinatura, cobranças, flag do teste grátis usado).
- As capas de exemplo do comparativo.
- Textos exatos, desde que escritos na documentação antes.
- Como o alcance é organizado no código, desde que trave a linha e seja chamado por toda rota que depende da assinatura.
