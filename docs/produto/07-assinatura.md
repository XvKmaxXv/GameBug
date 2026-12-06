# Assinatura

Esta página define a assinatura: os planos Básico e Premium, o teste grátis, as datas de cobrança, o upgrade, o downgrade, o cancelamento, a pendência e os cruzamentos com a compra e o aluguel. Os pagamentos são fictícios: nenhum dinheiro nem cartão de verdade é usado. O cartão e os cartões mágicos seguem a [página de carrinho e compra](05-carrinho-e-compra); o aluguel, a [página de aluguel](06-aluguel).

## Planos

| Plano   | Id        | Preço mensal | Jogos inclusos                                             |
| ------- | --------- | ------------ | ---------------------------------------------------------- |
| Básico  | `basico`  | R$ 29,90     | os 10 jogos marcados "Básico" no catálogo                  |
| Premium | `premium` | R$ 49,90     | os 20 jogos marcados "Premium" (inclui todos os do Básico) |

- Os jogos de cada plano são os do campo `planos` do catálogo, que deixa de ser só informativo.
- **Teste grátis:** 7 dias, nos dois planos.

## Datas: período, âncora e próxima cobrança

- Toda data da assinatura é um **dia de Brasília** (`AAAA-MM-DD`, UTC−3 fixo), pelo relógio de teste da sessão. As cobranças acontecem às **00:00** (Brasília) do dia de cobrança.
- **Dia âncora:** o dia do mês da primeira cobrança paga (no teste grátis, o dia do fim do teste). Ele não muda depois.
- **Próxima cobrança:** o dia âncora do mês seguinte. Se o mês não tem esse dia, é o **último dia** do mês. A âncora original vale de novo no mês seguinte.
  - Assina em 31/01: cobranças em 28/02 (29/02 em ano bissexto), 31/03, 30/04, 31/05...
  - Virada de ano: assina em 15/12, a próxima é em 15/01 do ano seguinte.
- **Período atual:** do dia da última cobrança (ou do início) até a véspera da próxima cobrança, inclusive. `dias_no_periodo` é o número de dias desse intervalo.
- **Dias restantes do período:** de hoje até a véspera da próxima cobrança, contando hoje (dias de calendário, sem horas).

## Status

| Status      | Quando                                                               | Acesso aos jogos do plano |
| ----------- | -------------------------------------------------------------------- | ------------------------- |
| `teste`     | No teste grátis, antes da primeira cobrança                          | Sim                       |
| `ativa`     | Pagamento em dia                                                     | Sim                       |
| `cancelada` | Cancelada pelo usuário, ainda dentro do período pago (ou do teste)   | Sim, até o fim do período |
| `pendente`  | A cobrança da renovação foi recusada                                 | **Não**                   |
| `encerrada` | Acabou: o cancelamento chegou ao fim ou a pendência passou de 7 dias | Não                       |

- O status é **calculado e alcançado na leitura**, pelo relógio da sessão (próxima seção).
- Por caixa de areia (sessão), há no máximo **uma** assinatura não encerrada. As encerradas ficam no histórico, e `GET /api/subscription` mostra a mais recente.

## Renovação automática (o "alcance")

Toda rota que lê ou depende da assinatura (as rotas da assinatura, a biblioteca, "Jogar", o detalhe do jogo, o carrinho com aluguel e o checkout) primeiro processa as datas de cobrança que já chegaram, **em ordem**, uma por vez:

- **`teste` ou `ativa`** com a data de cobrança chegada: cobra o plano no cartão salvo.
  - Se havia downgrade agendado, ele vale **nesta data, antes da cobrança**: o plano passa a ser o Básico e a cobrança é pelo preço do Básico, aprovada ou recusada.
  - **Aprovada:** status `ativa`, novo período (do dia da cobrança à véspera da próxima).
  - **Recusada:** status `pendente` desde aquele dia, com o motivo; o período não avança. O plano da pendência é o do ciclo cobrado (o Básico, se havia downgrade).
- **`cancelada`** com o fim do período chegado: `encerrada`, sem cobrança.
- **`pendente` há 7 dias** (às 00:00 do 7º dia depois da recusa): `encerrada`.
- Cada cobrança processada fica no histórico com a data em que aconteceu (00:00 do dia de cobrança), não a hora da leitura.
- Duas leituras simultâneas não cobram o mesmo ciclo duas vezes.

## Cartão e cartões mágicos

- O formulário de cartão é o do checkout (número com máscara e Luhn, nome, validade `MM/AA`, CVV), **sem parcelas**. Erros iguais aos do checkout (422 com `errors[]` e as mesmas mensagens).
- **Cartão vencido** (validade antes do mês atual do relógio): **422** "Cartão vencido.", no campo `cartao.validade`.
- O número decide o resultado:

| Número                                  | Ao assinar, trocar o cartão ou fazer upgrade           | Nas renovações                                   |
| --------------------------------------- | ------------------------------------------------------ | ------------------------------------------------ |
| `4111 1111 1111 1111` e qualquer válido | Aprovado                                               | Aprovada                                         |
| `4000 0000 0000 0002`                   | Recusado: "Pagamento recusado pelo emissor." (**402**) | não se aplica                                    |
| `4000 0000 0000 9995`                   | Recusado: "Saldo insuficiente." (**402**)              | não se aplica                                    |
| `4000 0000 0000 0341` (novo)            | Aprovado                                               | **Recusada**: "Pagamento recusado pelo emissor." |

- **"Nas renovações"** inclui toda cobrança no **cartão salvo**: a renovação automática e o "Pagar agora". Com o `…0341` salvo, a pendência só sai trocando o cartão.
- **Histórico:**
  - cobranças no cartão salvo (renovação e "Pagar agora") ficam no histórico, aprovadas ou recusadas;
  - cobranças com um cartão digitado na hora (assinar, upgrade, trocar o cartão pagando a pendência) só entram no histórico se aprovadas. Recusadas respondem 402 e não deixam rastro.
- Na renovação, o cartão salvo **vencido** naquela data também recusa, com o motivo "Cartão vencido.".
- No teste grátis o cartão é **verificado** (os de recusa dão 402 e nada é criado), mas **não é cobrado**.
- A API guarda só o final (4 dígitos), a validade e o resultado das renovações, nunca o número inteiro nem o CVV.

## Assinar

- Pela tela `/assinatura` (botões "Assinar" e "Começar teste grátis de 7 dias" em cada plano) ou por `POST /api/subscription`.
- **Com teste grátis:** status `teste`, sem cobrança. O teste cobre o dia de hoje e os 6 seguintes; a primeira cobrança é às 00:00 do dia **hoje + 7**.
  - Exemplo: começa o teste em 05/12, o teste vai até 11/12 e a primeira cobrança é em 12/12. A âncora é 12.
  - O teste grátis vale **uma vez por caixa de areia** (o reset devolve) e só para quem **nunca assinou** nela: qualquer assinatura criada, com ou sem teste, gasta o direito. Pedir de novo: **409** "Você já usou o teste grátis.".
- **Sem teste grátis:** cobra o plano na hora. Aprovado: `ativa`, período de hoje até a véspera do mesmo dia do mês seguinte, âncora igual ao dia de hoje. Recusado: 402 e nada é criado.
- Já tem assinatura não encerrada: **409** "Você já tem uma assinatura.".
- Resposta **201** com a assinatura (e a cobrança, quando houve).
- **Assinar de novo** depois de `encerrada` é permitido, como uma assinatura nova (sem teste grátis se ele já foi usado).

## Upgrade, downgrade e reativação do plano

`PATCH /api/subscription` com `{ "plano": ... }`.

**Upgrade (Básico para Premium):**

- Em `ativa`: vale **na hora**. Cobra a diferença proporcional aos dias restantes do período:

  `(4990 − 2990) × dias_restantes ÷ dias_no_periodo`, arredondado ao centavo (meio centavo para cima).

  - Exemplo: período de 30 dias, 10 dias restantes: 2000 × 10 ÷ 30 = 666,67, ou seja, **R$ 6,67**.
  - No último dia do período, `dias_restantes` é 1: num período de 30 dias, R$ 0,67.
  - A próxima cobrança e a âncora não mudam; a próxima cobrança já é do Premium.
  - Upgrade recusado: 402 e nada muda.

- Em `teste`: vale na hora, sem cobrança; o fim do teste não muda.

**Downgrade (Premium para Básico):**

- Em `ativa`: **agendado** para a próxima cobrança. Até lá a assinatura continua Premium, com acesso aos 20 jogos. A tela mostra "Muda para Básico em DD/MM/AAAA". Não há reembolso.
- Em `teste`: vale na hora.

**Outros casos:**

- **Voltar ao plano atual com downgrade agendado** (Premium com mudança para Básico agendada, pedindo Premium): desfaz o agendamento, sem cobrança.
- **Pedir o Básico com o downgrade já agendado:** **200**, nada muda (o downgrade continua agendado, sem cobrança).
- Mesmo plano sem nada agendado: **409** "Você já está neste plano.".
- Em `pendente`: **409** "Pague a cobrança pendente antes de mudar de plano.". Em `cancelada`: **409** "Reative a assinatura antes de mudar de plano.". Em `encerrada`: **409** "Esta assinatura terminou. Assine de novo.".
- Resposta **200** com a assinatura (e a cobrança do upgrade, quando houve).

## Cancelar, reativar, trocar o cartão e pagar a pendência

**Cancelar** (`DELETE /api/subscription`; na tela, "Cancelar assinatura" com diálogo de confirmação):

- Em `ativa` ou `teste`: status `cancelada`, com acesso até a véspera da próxima cobrança ("Acesso até DD/MM/AAAA"). Nada mais é cobrado. Um downgrade agendado é descartado. Cancelar no teste não cobra nada; o acesso vai até o último dia do teste.
- Em `pendente`: `encerrada` na hora.
- Já `cancelada` ou `encerrada`: **409** "Esta assinatura já foi cancelada.".

**Reativar** (`POST /api/subscription/reactivate`): só em `cancelada`, antes do fim. Volta ao status anterior (`ativa` ou `teste`), com as mesmas datas, sem cobrança. Em outro status: **409** "Só uma assinatura cancelada pode ser reativada.". Depois da data de cobrança, a assinatura já está `encerrada` (o alcance roda antes), então reativar é impossível.

**Trocar o cartão** (`PUT /api/subscription/card`), em `teste`, `ativa`, `cancelada` ou `pendente`:

- O cartão novo é verificado como ao assinar (402 nos de recusa; o cartão antigo continua).
- Cartão vencido: **422** "Cartão vencido." no campo `cartao.validade`, antes de olhar o status da assinatura (inclusive em `encerrada`).
- Em `pendente`, trocar o cartão **paga a pendência na hora** com o cartão novo. Aprovado: `ativa`, com o período do ciclo que estava pendente (mesma âncora, mesma próxima cobrança, cobrança pelo preço cheio do plano). Recusado: 402, continua `pendente` e o cartão não é trocado.
- Em `encerrada`: **409** "Esta assinatura terminou. Assine de novo.".

**Pagar agora** (`POST /api/subscription/retry`): só em `pendente`. Cobra de novo o cartão salvo (valem as regras "nas renovações"). Aprovado: mesmo resultado da troca de cartão. Recusado: 402, continua `pendente`, e a cobrança recusada (`pendencia`) entra no histórico. Em outro status: **409** "Não há cobrança pendente.".

## Acesso e cruzamentos com compra e aluguel

- **"Jogar"** leva à tela do jogo (`/jogar/{slug}`, veja [Área do usuário](08-area-do-usuario)), que chama o `play` e abre o minijogo se ele foi **comprado**, se tem **aluguel ativo** ou se está no **plano** de uma assinatura `teste`, `ativa` ou `cancelada` (dentro do período).
- **Sem acesso a um jogo de plano** (e sem compra nem aluguel ativo), a resposta é **403**:
  - assinatura `pendente` que cobriria o jogo: "Sua assinatura está com pagamento pendente.";
  - jogo fora do plano atual (por exemplo, jogo Premium com assinatura Básico): "Este jogo está no plano Premium.";
  - sem assinatura (ou `encerrada`): "Assine o plano Básico para jogar." (ou "Premium", o menor plano que inclui o jogo).
  - As mensagens de aluguel (agendado, expirado) têm prioridade quando o jogo foi alugado.
  - Jogo fora de qualquer plano, não comprado e nunca alugado: **404**, como no aluguel.
- **Alugar um jogo incluso no plano** com assinatura `teste`, `ativa` ou `cancelada`: **409** "Este jogo está incluso na sua assinatura.". Vale no carrinho, na renovação de aluguel e no checkout. Com `pendente`, pode alugar.
- **Comprar um jogo incluso no plano:** pode, pelo preço normal (a compra é permanente e a assinatura pode acabar). O detalhe mostra "Incluso na sua assinatura" ao lado do "Comprar".
- **Aluguel ativo de um jogo que passa a estar no plano** (assinou depois de alugar): o aluguel continua até vencer, sem reembolso. A renovação desse aluguel é recusada pela regra acima.
- **Downgrade ou fim da assinatura:** os jogos do plano perdem o acesso; os comprados e alugados continuam.
- **Jogo comprado que também está no plano:** continua em "Comprados" e também aparece em "Do plano".

## Casos de borda

- **Avançar muitos meses de uma vez** processa todas as renovações em ordem; o histórico ganha uma cobrança por mês. Com o cartão `…0341`, a primeira renovação já recusa e, 7 dias depois, a assinatura é `encerrada`.
- **Cartão que vence no meio:** salvo com validade `12/26`, a renovação de janeiro de 2027 recusa com "Cartão vencido.".
- **Os aluguéis e as compras** não mudam a assinatura. O acesso por aluguel expirado não vale para jogos do plano.

## Telas

**`/assinatura`** (link "Assinatura" no cabeçalho, para todos; sem login o comparativo aparece e os botões levam ao login):

- **Comparativo:** dois cartões, Básico e Premium, com preço ("R$ 29,90/mês"), número de jogos inclusos, até 4 capas de exemplo e o link "Ver os jogos do plano" (para `/jogos?plano=basico`). Botões "Assinar" e "Começar teste grátis de 7 dias" (este some quando o teste já foi usado). O plano da assinatura atual mostra o selo **"Seu plano"**.
- **Formulário de cartão:** abre ao escolher assinar, com o resumo ("Premium — R$ 49,90/mês", ou "Teste grátis até DD/MM/AAAA, depois R$ 49,90/mês") e o botão "Confirmar assinatura".
- **Minha assinatura** (quando há uma não encerrada): plano, status em português ("Em teste grátis", "Ativa", "Cancelada", "Pagamento pendente"), "Próxima cobrança: R$ X em DD/MM/AAAA" (ou "Acesso até DD/MM/AAAA" na cancelada), cartão "final 1111" e o downgrade agendado, quando houver. As ações dependem do status: "Mudar para Premium" (com o valor proporcional na confirmação), "Mudar para Básico", "Manter Premium", "Cancelar assinatura", "Reativar", "Trocar cartão" e "Pagar agora".
  - Pendente: aviso no topo "Não conseguimos cobrar a sua assinatura: <motivo> Atualize o cartão até DD/MM/AAAA para não perder o acesso.".
- **Diálogo de cancelamento:** "Cancelar assinatura?", com "Você mantém o acesso até DD/MM/AAAA." (em `pendente`, onde o cancelamento encerra na hora: "A assinatura termina agora e você perde o acesso aos jogos do plano."; o erro da API aparece dentro do diálogo, que continua aberto) e os botões "Cancelar assinatura" e "Voltar". É um modal acessível: o foco vai para dentro, o Tab fica preso nele, Esc fecha e o foco volta ao botão que o abriu.
- **Histórico de cobranças:** tabela com número (`AS-0001`), data, descrição ("Assinatura Premium", "Renovação Básico", "Upgrade para Premium"), valor, cartão final e status ("Aprovada", "Recusada: <motivo>"). Vazia: "Nenhuma cobrança ainda.".

**Detalhe do jogo:** o texto "Incluso no plano Básico/Premium" leva a `/assinatura`. Com acesso pelo plano, aparece o selo "Incluso na sua assinatura" e o botão "Jogar". O "Alugar" fica desativado, com a dica "Este jogo está incluso na sua assinatura.".

**Biblioteca:** terceira aba **"Do plano"**, com os jogos do plano com acesso e o botão "Jogar". Sem assinatura com acesso: "Você não tem uma assinatura ativa" e o link para `/assinatura`. Com `pendente`: o aviso da pendência e a lista com "Jogar" desativado.

## Estado inicial

- **Todos** os usuários de teste e as contas do cadastro começam **sem assinatura** e com o teste grátis disponível. O reset volta a este estado.
- A biblioteca inicial já dá dois cruzamentos prontos: **Noite sem Lua** (alugado e ativo) está no Básico e no Premium; **Arena de Gelo** (comprado) está só no Premium.
- As cobranças da assinatura são numeradas `AS-0001`, `AS-0002`... por caixa de areia, fora dos pedidos `GB-XXXX`.

## API

Tag "Assinatura" no Swagger. "Biblioteca", "Catálogo" e "Carrinho e Checkout" ganham campos. Sem login, as rotas de assinatura respondem **401** (só `GET /api/plans` é aberto).

| Rota                                | O que faz                                                                                                                                 |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/plans`                    | Sem login. Os 2 planos: `id`, `nome`, `preco`, `jogos_inclusos`, `teste_gratis_dias`. Com login, ganha `teste_gratis_disponivel` e `hoje` |
| `GET /api/subscription`             | A assinatura atual (a não encerrada, ou a última encerrada) → 200. Nunca assinou → **404**                                                |
| `POST /api/subscription`            | `{ plano, teste_gratis, cartao: { numero, nome, validade, cvv } }` → **201** `{ assinatura, cobranca }` (`cobranca` é null no teste)      |
| `PATCH /api/subscription`           | `{ plano }` → **200** `{ assinatura, cobranca }`                                                                                          |
| `DELETE /api/subscription`          | Cancela → **200** com a assinatura                                                                                                        |
| `POST /api/subscription/reactivate` | Reativa → **200** com a assinatura                                                                                                        |
| `PUT /api/subscription/card`        | `{ cartao }` → **200** `{ assinatura, cobranca }` (`cobranca` só quando pagou a pendência)                                                |
| `POST /api/subscription/retry`      | Paga a pendência com o cartão salvo → **200** `{ assinatura, cobranca }`                                                                  |
| `GET /api/subscription/charges`     | Cobranças da caixa de areia, da mais nova para a mais antiga                                                                              |
| `GET /api/library`                  | Ganha `do_plano`: os jogos do plano (`jogo_id`, `slug`, `nome`) e `acesso` (`true` ou `false`)                                            |
| `GET /api/games/{id}`               | Com login, ganha `incluso_na_assinatura` (`true` quando a assinatura dá acesso ao jogo)                                                   |
| `GET /api/games`                    | Ganha o filtro `plano=basico` ou `plano=premium`                                                                                          |

- **Assinatura na resposta:** `id`, `plano`, `status`, `iniciada_em`, `teste_ate` (último dia do teste, ou null), `periodo_inicio`, `periodo_fim` (último dia do período atual), `proxima_cobranca` (`{ data, valor, plano }`, ou null quando cancelada, pendente ou encerrada), `dia_ancora`, `acesso_ate` (último dia com acesso, só na cancelada), `downgrade_para` (`"basico"` ou null), `pendente_desde` e `motivo_recusa` (só na pendente), `encerrada_em`, `cartao` (`{ final, validade }`) e `hoje`.
- **`hoje`:** o dia de Brasília do relógio da sessão (`AAAA-MM-DD`), em `GET /api/plans` (com login) e na assinatura. A tela usa esse dia no resumo do teste grátis e no valor proporcional do upgrade.
- **Cobrança na resposta:** `id`, `numero` (`AS-0001`), `data`, `tipo` (`assinatura`, `renovacao`, `upgrade`, `pendencia`), `plano`, `valor`, `status` (`aprovada`, `recusada`), `motivo` (na recusada) e `cartao_final`.
- **Validação → 422**, com o campo errado: `plano` fora de `basico` e `premium`, `teste_gratis` não booleano, cartão com formato inválido (mesmas regras do checkout).
- Pagamento recusado: **402** com o motivo, como no checkout.
- **Nunca assinou:** `PATCH` e `DELETE /api/subscription`, `POST /api/subscription/reactivate`, `PUT /api/subscription/card` e `POST /api/subscription/retry` respondem **404** "Você não tem assinatura."; `GET /api/subscription/charges` responde **200** com a lista vazia (`[]`).

### Mensagens e status de erro

| Situação                                                   | Status                                                                                                        | Mensagem                                                                   |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Nunca assinou (`GET /api/subscription` e as rotas de ação) | 404                                                                                                           | "Você não tem assinatura."                                                 |
| Já tem assinatura não encerrada                            | 409                                                                                                           | "Você já tem uma assinatura."                                              |
| Teste grátis já usado                                      | 409                                                                                                           | "Você já usou o teste grátis."                                             |
| Mesmo plano, nada agendado                                 | 409                                                                                                           | "Você já está neste plano."                                                |
| Mudar de plano em `pendente`                               | 409                                                                                                           | "Pague a cobrança pendente antes de mudar de plano."                       |
| Mudar de plano em `cancelada`                              | 409                                                                                                           | "Reative a assinatura antes de mudar de plano."                            |
| Mudar de plano em `encerrada`                              | 409                                                                                                           | "Esta assinatura terminou. Assine de novo."                                |
| Cancelar `cancelada` ou `encerrada`                        | 409                                                                                                           | "Esta assinatura já foi cancelada."                                        |
| Reativar fora de `cancelada`                               | 409                                                                                                           | "Só uma assinatura cancelada pode ser reativada."                          |
| Trocar o cartão em `encerrada`                             | 409                                                                                                           | "Esta assinatura terminou. Assine de novo."                                |
| "Pagar agora" fora de `pendente`                           | 409                                                                                                           | "Não há cobrança pendente."                                                |
| Cartão recusado                                            | 402                                                                                                           | "Pagamento recusado pelo emissor." / "Saldo insuficiente."                 |
| Cartão vencido                                             | 422 (campo `cartao.validade`); na renovação, o motivo; no upgrade com o cartão salvo vencido, 402 e nada muda | "Cartão vencido."                                                          |
| "Jogar" com `pendente` que cobriria o jogo                 | 403                                                                                                           | "Sua assinatura está com pagamento pendente."                              |
| "Jogar" jogo fora do plano atual                           | 403                                                                                                           | "Este jogo está no plano Premium."                                         |
| "Jogar" jogo de plano sem assinatura                       | 403                                                                                                           | "Assine o plano Básico para jogar." / "Assine o plano Premium para jogar." |
| Alugar jogo incluso na assinatura                          | 409                                                                                                           | "Este jogo está incluso na sua assinatura."                                |

## Critérios de aceite

- **Dado** um usuário de teste novo, **quando** abro `/assinatura`, **então** vejo o comparativo com Básico (R$ 29,90/mês) e Premium (R$ 49,90/mês), os dois botões "Começar teste grátis de 7 dias" e nenhum selo "Seu plano".
- **Dado** um visitante sem login, **quando** abro `/assinatura` e clico em "Assinar", **então** vou ao login.
- **Dado** `GET /api/subscription` de quem nunca assinou, **quando** envio, **então** recebo 404 "Você não tem assinatura.".
- **Dado** que nunca assinei, **quando** envio `PATCH` ou `DELETE /api/subscription`, `POST /api/subscription/reactivate`, `PUT /api/subscription/card` ou `POST /api/subscription/retry`, **então** recebo 404 "Você não tem assinatura.", e `GET /api/subscription/charges` responde 200 com `[]`.
- **Dado** hoje 05/12, **quando** começo o teste grátis do Premium com o cartão `4111 1111 1111 1111`, **então** o status é `teste`, `teste_ate` é 11/12, a primeira cobrança é em 12/12 (`dia_ancora` 12) e `cobranca` é null.
- **Dado** o teste grátis em curso, **quando** avanço o relógio até 00:00 de 12/12 e leio a assinatura, **então** o status é `ativa` e o histórico tem a cobrança `AS-0001` de R$ 49,90, tipo `renovacao`, na data 12/12.
- **Dado** o teste grátis em curso, **quando** avanço o relógio até 23:59 de 11/12, **então** o status ainda é `teste`.
- **Dado** que já tive uma assinatura (mesmo encerrada), **quando** peço o teste grátis de novo, **então** recebo 409 "Você já usou o teste grátis." e o botão do teste não aparece na tela.
- **Dado** o cartão `4000 0000 0000 0002`, **quando** assino, **então** recebo 402 "Pagamento recusado pelo emissor." e nenhuma assinatura nem cobrança é criada.
- **Dado** o cartão `4000 0000 0000 9995`, **quando** assino, **então** recebo 402 "Saldo insuficiente.".
- **Dado** um cartão com validade anterior ao mês atual do relógio, **quando** assino, **então** recebo 422 no campo `cartao.validade` com "Cartão vencido.".
- **Dado** que já tenho uma assinatura não encerrada, **quando** assino de novo, **então** recebo 409 "Você já tem uma assinatura.".
- **Dado** `plano` "gold", **quando** envio `POST /api/subscription`, **então** recebo 422 no campo `plano`.
- **Dado** que assinei o Básico sem teste em 31/01, **quando** avanço o relógio até 28/02, **então** a cobrança do mês cai em 28/02 e a próxima cobrança é em 31/03 (`dia_ancora` 31).
- **Dado** a mesma assinatura, **quando** avanço até 31/03 e depois 30/04, **então** as cobranças caem em 31/03 e 30/04.
- **Dado** que assino em 15/12, **quando** leio a assinatura, **então** a próxima cobrança é em 15/01 do ano seguinte.
- **Dado** um Básico `ativa` com período de 30 dias e 10 dias restantes, **quando** faço upgrade para Premium, **então** pago R$ 6,67 (cobrança tipo `upgrade`), o acesso aos jogos Premium é imediato e a próxima cobrança é de R$ 49,90 na mesma data.
- **Dado** um Básico `ativa` no último dia do período (período de 30 dias), **quando** faço upgrade, **então** pago R$ 0,67.
- **Dado** um Básico em `teste`, **quando** faço upgrade, **então** não pago nada e o fim do teste não muda.
- **Dado** o upgrade com o cartão `4000 0000 0000 0002`, **quando** envio, **então** recebo 402 e o plano continua Básico.
- **Dado** um Premium `ativa`, **quando** peço o Básico, **então** a assinatura continua Premium com `downgrade_para` "basico", a tela mostra "Muda para Básico em DD/MM/AAAA" e os 20 jogos continuam abrindo.
- **Dado** o downgrade agendado, **quando** o relógio chega na data da cobrança, **então** o plano é Básico e a cobrança é de R$ 29,90.
- **Dado** o downgrade agendado, **quando** peço Premium de novo, **então** o agendamento some, sem cobrança.
- **Dado** o downgrade agendado, **quando** peço o Básico de novo, **então** recebo 200, sem cobrança, e `downgrade_para` continua "basico".
- **Dado** um Premium em `teste`, **quando** peço o Básico, **então** vale na hora.
- **Dado** o plano atual sem nada agendado, **quando** peço o mesmo plano, **então** recebo 409 "Você já está neste plano.".
- **Dado** uma assinatura `ativa`, **quando** cancelo, **então** o status é `cancelada`, `acesso_ate` é a véspera da próxima cobrança, os jogos do plano continuam abrindo e nada mais é cobrado.
- **Dado** uma assinatura `cancelada`, **quando** o relógio chega na data de fim do período, **então** o status é `encerrada` e os jogos do plano deixam de abrir.
- **Dado** uma assinatura `cancelada`, **quando** reativo antes do fim, **então** volta a `ativa` (ou `teste`), com as mesmas datas e sem cobrança.
- **Dado** uma assinatura `ativa`, **quando** reativo, **então** recebo 409 "Só uma assinatura cancelada pode ser reativada.".
- **Dado** uma assinatura `cancelada`, **quando** cancelo de novo, **então** recebo 409 "Esta assinatura já foi cancelada.".
- **Dado** o diálogo de cancelamento aberto, **quando** uso Tab, Shift+Tab e Esc, **então** o foco fica preso no diálogo, Esc fecha e o foco volta ao botão "Cancelar assinatura" da página.
- **Dado** uma assinatura com o cartão `4000 0000 0000 0341`, **quando** o relógio chega na data de cobrança, **então** a assinatura fica `pendente` com o motivo "Pagamento recusado pelo emissor.", os jogos do plano deixam de abrir (403 "Sua assinatura está com pagamento pendente.") e a tela mostra o aviso da pendência.
- **Dado** uma assinatura `pendente` com o `…0341`, **quando** uso "Pagar agora", **então** recebo 402, continua `pendente` e a cobrança recusada (`pendencia`) aparece no histórico.
- **Dado** uma assinatura `pendente`, **quando** troco o cartão para `4111 1111 1111 1111`, **então** a pendência é paga na hora, o status é `ativa` e a âncora e a próxima cobrança são as do ciclo que estava pendente.
- **Dado** uma assinatura `pendente`, **quando** troco o cartão para um de recusa, **então** recebo 402, continua `pendente` e o cartão salvo não muda.
- **Dado** uma assinatura `pendente`, **quando** o relógio passa 7 dias da recusa (00:00 do 7º dia), **então** o status é `encerrada`.
- **Dado** uma assinatura `pendente`, **quando** peço upgrade ou downgrade, **então** recebo 409 "Pague a cobrança pendente antes de mudar de plano.".
- **Dado** uma assinatura `ativa`, **quando** uso "Pagar agora", **então** recebo 409 "Não há cobrança pendente.".
- **Dado** uma assinatura `encerrada`, **quando** troco o cartão, **então** recebo 409 "Esta assinatura terminou. Assine de novo.".
- **Dado** uma assinatura `encerrada`, **quando** peço upgrade ou downgrade, **então** recebo 409 "Esta assinatura terminou. Assine de novo.".
- **Dado** um cartão com validade anterior ao mês atual do relógio, **quando** troco o cartão (em qualquer status, inclusive `encerrada`), **então** recebo 422 no campo `cartao.validade` com "Cartão vencido.".
- **Dado** uma assinatura `encerrada`, **quando** assino de novo, **então** é uma assinatura nova e o teste grátis não é oferecido.
- **Dado** o cartão salvo com validade `12/26`, **quando** o relógio chega na renovação de janeiro de 2027, **então** a assinatura fica `pendente` com o motivo "Cartão vencido.".
- **Dado** uma assinatura `ativa` com o `…0341`, **quando** avanço o relógio 3 meses de uma vez, **então** a primeira renovação fica recusada no histórico e, como os 7 dias de pendência já passaram, a assinatura está `encerrada`.
- **Dado** uma assinatura `ativa` com cartão aprovado, **quando** avanço o relógio 3 meses de uma vez, **então** o histórico ganha uma cobrança por mês, em ordem, com as datas de cobrança.
- **Dado** um Básico `ativa`, **quando** abro um jogo Premium que não é do Básico, **então** "Jogar" responde 403 "Este jogo está no plano Premium.".
- **Dado** que não tenho assinatura, **quando** uso "Jogar" num jogo do Básico não comprado nem alugado, **então** recebo 403 "Assine o plano Básico para jogar.".
- **Dado** um jogo fora de qualquer plano, não comprado e nunca alugado, **quando** uso "Jogar", **então** recebo 404 "Este jogo não está na sua biblioteca.".
- **Dado** uma assinatura `ativa` que inclui o jogo, **quando** tento alugá-lo, **então** recebo 409 "Este jogo está incluso na sua assinatura." e o botão "Alugar" fica desativado com essa dica.
- **Dado** uma assinatura `pendente`, **quando** alugo um jogo do plano, **então** o aluguel é permitido.
- **Dado** uma assinatura `ativa`, **quando** compro um jogo do plano, **então** a compra vale pelo preço normal e o jogo aparece em "Comprados" e em "Do plano".
- **Dado** o `qa_user` com assinatura, **quando** abro a aba "Do plano" da `/biblioteca`, **então** vejo os jogos do plano com "Jogar". Sem assinatura com acesso, vejo "Você não tem uma assinatura ativa" e o link para `/assinatura`.
- **Dado** um Premium, **quando** o downgrade passa a valer, **então** os jogos que eram só do Premium perdem o acesso, e os comprados e alugados continuam abrindo.
- **Dado** `GET /api/games?plano=basico`, **quando** envio, **então** recebo só os 10 jogos do Básico; com `plano=premium`, os 20 do Premium.
- **Dado** `GET /api/plans`, **quando** envio com login, **então** a resposta traz `teste_gratis_disponivel` e `hoje`.
- **Dado** o histórico de cobranças, **quando** abro a `/assinatura`, **então** as cobranças estão numeradas `AS-0001`, `AS-0002`..., da mais nova para a mais antiga, e vazio mostra "Nenhuma cobrança ainda.".
- **Dado** o reset dos dados de teste, **quando** abro `/assinatura`, **então** não há assinatura e o teste grátis volta a estar disponível.
