# Aluguel

Esta página define o aluguel de jogos: período, dia de início, vencimento, status, renovação, a biblioteca com a aba "Alugados" e o "Jogar". Tudo aqui exige **login**. Os pagamentos são fictícios: nenhum dinheiro nem cartão de verdade é usado. O carrinho, o checkout e os pedidos são os da [página de carrinho e compra](05-carrinho-e-compra).

## Regras de data

- **Toda data de aluguel segue o horário de Brasília** (UTC−3 fixo, sem horário de verão) e o **relógio de teste da sessão**. O fuso do navegador ou da máquina nunca muda o resultado.
- **"Hoje"** é o dia de Brasília do relógio da sessão.
- As datas aparecem como `DD/MM/AAAA`. Na API, `inicio` entra como `AAAA-MM-DD`.

## Período, início e vencimento

- **Períodos:** **3, 7 ou 14 dias**, com o preço de aluguel do jogo para o período (`aluguel.dias_3`, `dias_7`, `dias_14` no catálogo).
- **Dia de início:** de **hoje** até **hoje + 30 dias**.
- **Cobertura:** um aluguel de N dias com início no dia D vale de D até D + N − 1, inclusive. Ele **vence às 00:00 do dia D + N** (horário de Brasília): a partir dessa hora, em ponto, o aluguel já está `expirado`. Do mesmo modo, às 00:00 do dia de início um aluguel agendado já está `ativo`.

| Início | Dias | Dias cobertos      | Vence          |
| ------ | ---- | ------------------ | -------------- |
| 05/12  | 3    | 05, 06 e 07/12     | 00:00 de 08/12 |
| 28/12  | 7    | 28/12 a 03/01      | 00:00 de 04/01 |
| 30/12  | 3    | 30 e 31/12 e 01/01 | 00:00 de 02/01 |
| 29/01  | 3    | 29, 30 e 31/01     | 00:00 de 01/02 |
| 01/03  | 14   | 01/03 a 14/03      | 00:00 de 15/03 |

- Virada de mês e de ano seguem o calendário.
- **Quando começa o acesso:** às **00:00 do dia de início** ou no **pagamento** (cartão aprovado ou Pix confirmado), **o que vier depois**. Com início hoje, é na hora do pagamento; com início futuro, às 00:00 do dia de início.
- **Pix que atravessa a meia-noite:** se o Pix for confirmado depois que o dia de início já começou, o acesso começa na confirmação, e o vencimento continua o mesmo (o período é de dias de calendário).

## Preço

- O aluguel custa o **preço do período**, **sem promoção**: as promoções do catálogo valem só para compra.
- Aluguel não tem desconto de cupom (veja "Cupom e aluguel").

## Status do aluguel

| Status      | Quando                                                                                                   | "Jogar"                                  |
| ----------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `agendado`  | Pago, antes das 00:00 do dia de início (às 00:00 em ponto já é `ativo`)                                  | Não: "Seu aluguel começa em DD/MM/AAAA." |
| `ativo`     | Do começo do acesso (00:00 do dia de início, ou o pagamento se for depois disso) até antes do vencimento | Sim                                      |
| `expirado`  | **A partir do vencimento**: às 00:00 do dia D + N em ponto já é `expirado`                               | Não: "Seu aluguel expirou."              |
| `encerrado` | O jogo foi comprado durante o aluguel                                                                    | Pelo jogo comprado                       |

- O status é **calculado a cada leitura**, pelo relógio da sessão. Avançar o relógio passa um aluguel de `agendado` a `ativo` e de `ativo` a `expirado`, sem tarefa agendada.
- **`dias_restantes`**, só no `ativo`: quantos **dias de calendário** faltam, contando hoje. No último dia vale **1**. Nos outros status vale **0**, nunca negativo. Não conta horas: um aluguel pago às 15:00 do dia de início tem os mesmos dias restantes que um que começou às 00:00.

## Alugar pelo detalhe do jogo

O botão **"Alugar"** abre um painel na própria página, com:

- **Período**, em radio: "3 dias — R$ X", "7 dias — R$ Y", "14 dias — R$ Z". Nada vem marcado: escolher é obrigatório.
- **Início**, um campo de data `DD/MM/AAAA` com um botão que abre um **calendário**. O campo vem com hoje. Dá para digitar ou escolher no calendário.
  - No calendário, os dias antes de hoje e depois de hoje + 30 ficam **desativados** e são anunciados como indisponíveis. Dá para trocar de mês com "Mês anterior" e "Próximo mês".
  - O calendário funciona por **teclado** (setas mudam o dia, Enter escolhe, Esc fecha), cada dia tem nome acessível com a data completa e o calendário é anunciado ao leitor de tela.
- O texto **"Vence em DD/MM/AAAA às 00:00"**, atualizado ao escolher período e início.
- **"Adicionar ao carrinho"**, com o aviso "Adicionado ao carrinho" e o link "Ver carrinho".

**Erros do painel** (ao lado do campo, anunciados ao leitor de tela):

| Situação                  | Mensagem                                    |
| ------------------------- | ------------------------------------------- |
| Período não escolhido     | "Escolha o período."                        |
| Data com formato inválido | "Data inválida."                            |
| Data antes de hoje        | "A data de início não pode ser no passado." |
| Data depois de hoje + 30  | "Escolha um início em até 30 dias."         |

**Estados do botão "Alugar":**

- Jogo **comprado**: "Alugar" desativado (o "Comprar" mostra "Na sua biblioteca").
- Aluguel **ativo** ou **agendado**: o painel abre em modo renovação, com o texto "Alugado até DD/MM/AAAA".
- Jogo **no carrinho como aluguel**: "No carrinho" (desativado).
- Jogo **no carrinho como compra**: "Alugar" desativado, com a dica "Este jogo está no carrinho para compra.".
- Aluguel **expirado**: o painel normal, com calendário (é um aluguel novo).
- Sem login, "Alugar" leva ao login e volta para o jogo.

## Carrinho e checkout com aluguel

- Um jogo entra no carrinho **uma vez só**, como compra **ou** como aluguel. A segunda vez → **409** "Este jogo já está no carrinho.".
- Aluguel de jogo comprado → **409** "Você já tem este jogo.".
- Aluguel de jogo incluso na assinatura (`teste`, `ativa` ou `cancelada`) → **409** "Este jogo está incluso na sua assinatura." (no carrinho, na renovação e no checkout). Com assinatura `pendente`, pode alugar. Veja [Assinatura](07-assinatura).
- Aluguel novo de jogo com aluguel `ativo` ou `agendado` → **409** "Você já aluga este jogo. Use a renovação.".
- Jogo num Pix aguardando → **409** "Este jogo está num pedido aguardando pagamento." (vale para os dois tipos).
- O limite de **10 itens** conta compras e aluguéis.
- **Item de aluguel no carrinho:** mostra "Aluguel", o período e "de DD/MM/AAAA a DD/MM/AAAA" (o último dia coberto). Dá para **trocar o período** (lista suspensa) e **o início** (o mesmo campo de data com calendário). O total atualiza na hora.
- **Checkout:**
  - o resumo mostra os aluguéis com período e datas;
  - **início que já passou** (o relógio avançou desde que o item entrou) → **409** "A data de início de um aluguel já passou. Escolha outra." com o carrinho atual; nenhum pedido é criado;
  - o resto (formulário, cartões mágicos, Pix, idempotência, preço mudou) segue a página de carrinho e compra.
- **Pedido pago** com aluguel cria o aluguel. O pedido mostra o item como "Aluguel — 7 dias, de 05/12/2026 a 11/12/2026".
- **Pix aguardando** com aluguel: o aluguel só existe depois da confirmação. Pix expirado não cria aluguel.
- **Carrinho misto:** compras e aluguéis no mesmo pedido, com um pagamento só.

## Cupom e aluguel

- **O cupom não vale para aluguel.** A base do cupom é a soma só dos itens de **compra sem promoção**.
- Carrinho **só de aluguéis** + cupom → **422** "Este cupom não vale para aluguéis.".
- Carrinho com aluguel e compra, mas só compras em promoção → a mensagem da Etapa 3: "Este cupom não vale para jogos em promoção.".
- Um cupom aplicado sai do carrinho, com `aviso_cupom`, se a regra deixar de valer (por exemplo, ao remover a última compra e sobrarem só aluguéis).

## Renovação

- Só para aluguel `ativo` ou `agendado`. Pela biblioteca (botão "Renovar") ou pelo detalhe do jogo.
- A renovação escolhe só o **período** (3, 7 ou 14 dias), sem calendário: os dias somam **a partir do vencimento atual**. Exemplo: vence às 00:00 de 08/12, renova 7 dias → passa a vencer às 00:00 de 15/12.
- Entra no carrinho como item de aluguel do tipo renovação ("Renovação — 7 dias, até 14/12/2026"), com o preço do período, e é paga no checkout como qualquer item.
- **Limite:** depois da renovação, o **último dia coberto** não pode passar de **hoje + 60 dias** (ou seja, `vence_em` no máximo às 00:00 de hoje + 61) → **409** "A renovação passaria do limite de 60 dias.". Conferido ao renovar, ao trocar o período no carrinho e no checkout.
- Aluguel `expirado` não renova → **409** "Este aluguel expirou. Alugue de novo.". Na tela, o botão vira "Alugar de novo", que abre o painel normal.
- Se o aluguel vencer com a renovação ainda no carrinho, o checkout responde **409** "Este aluguel expirou. Alugue de novo." e não cria pedido.
- **Renovação paga por Pix:** se o aluguel vencer antes da confirmação, "Simular pagamento" responde **409** "Este aluguel expirou. Alugue de novo." e o Pix continua aguardando até vencer. O limite de 60 dias não é conferido de novo na confirmação.
- Pago, a renovação **estende o mesmo aluguel**. O histórico do aluguel mostra o pedido de origem e o de cada renovação.

## Cruzamentos com a compra

- **Comprar um jogo alugado:** pode, pelo preço normal de compra (sem desconto pelo aluguel). No pagamento, o aluguel fica `encerrado` e o jogo entra na biblioteca como comprado. Um aluguel `agendado` também é encerrado. **Não há reembolso.**
- **Alugar um jogo comprado:** recusado (409 "Você já tem este jogo.").
- **Um aluguel por contratação:** alugar de novo um jogo cujo aluguel expirou cria um aluguel novo, e o expirado continua na aba "Alugados". Por jogo, há no máximo **um** aluguel `ativo` ou `agendado` ao mesmo tempo.

## Biblioteca (`/biblioteca`) e "Jogar"

- Duas abas: **"Comprados"** (a lista descrita em carrinho e compra) e **"Alugados"**. A assinatura acrescenta a terceira, **"Do plano"** (veja [Assinatura](07-assinatura)).
- **Alugados:** capa, nome, status e a data que importa:
  - `agendado`: "Começa em DD/MM/AAAA";
  - `ativo`: "Vence em DD/MM/AAAA às 00:00" e "Faltam N dias" ("Último dia" quando N = 1);
  - `expirado`: "Expirou em DD/MM/AAAA";
  - `encerrado`: "Comprado em DD/MM/AAAA".
- **Ordem da API:** `GET /api/library` e `GET /api/rentals` devolvem ativos (vencimento mais próximo primeiro), agendados, expirados, encerrados. A tela abre as abas por nome (A–Z); a busca e a ordenação estão descritas em [Área do usuário](08-area-do-usuario).
- **Botões:** "Jogar", "Renovar" (ativo e agendado), "Alugar de novo" (expirado).
- Enquanto a lista não chega, a aba mostra o texto **"Carregando..."** (nunca o estado vazio).
- Aba vazia: "Você ainda não alugou jogos" e link para `/jogos`.
- **"Jogar"** (também nos comprados) pede acesso à API. Com acesso, a tela do jogo (`/jogar/{slug}`, veja [Área do usuário](08-area-do-usuario)) abre o minijogo. Sem acesso, mostra a mensagem do status e o botão fica desativado na lista.
  - Tem acesso quem **comprou** o jogo, tem aluguel **ativo** dele ou tem o jogo no **plano** de uma assinatura `teste`, `ativa` ou `cancelada` (veja [Assinatura](07-assinatura)).
  - Sem acesso, a mensagem vem do aluguel `agendado`, se houver; senão, do expirado mais recente.
  - Sem aluguel a considerar e com jogo de plano, a mensagem vem da assinatura: "Sua assinatura está com pagamento pendente.", "Este jogo está no plano Premium." ou "Assine o plano Básico para jogar." (ou "Premium"), todas **403**.

## Estado inicial

- Os usuários de teste pré-cadastrados têm, além dos 2 jogos comprados, **2 aluguéis**, vindos do pedido pago **`GB-0003`**, feito **5 dias antes do dia de hoje da sessão**:
  - **Reino de Quartzo** (`reino-de-quartzo`), **3 dias**, já **expirado** (venceu há 2 dias);
  - **Noite sem Lua** (`noite-sem-lua`), **7 dias**, **ativo**, vencendo em **2 dias** (`dias_restantes` = 2).
- O próximo pedido é o **`GB-0004`**. O `GB-0003` aparece em `/pedidos` com data do passado e não gera e-mail.
- **Contas do cadastro** começam sem aluguéis e sem pedidos: o primeiro pedido delas é o `GB-0001`.
- O reset (`POST /api/test/reset`) volta a este estado, com as datas recalculadas a partir do relógio da sessão.

## E-mails

O e-mail **"Pedido GB-XXXX confirmado"** lista os aluguéis com o período e as datas de início e de vencimento. Não há e-mail de aviso de vencimento.

## API

Tag "Aluguel" no Swagger. "Carrinho e Checkout" e "Biblioteca" ganham campos.

| Rota                               | O que faz                                                                                                                        |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/cart/items`             | Aceita `{ "jogo_id": ..., "tipo": "aluguel", "dias": 7, "inicio": "2026-12-05" }` → **201** com o carrinho. Sem `tipo`, é compra |
| `PATCH /api/cart/items/{jogo_id}`  | Troca `dias` e/ou `inicio` de um aluguel → **200** com o carrinho                                                                |
| `GET /api/rentals`                 | Aluguéis da sessão, com `status`, `inicio`, `vence_em`, `dias_restantes` e histórico de pedidos                                  |
| `GET /api/rentals/{id}`            | Detalhe do aluguel                                                                                                               |
| `POST /api/rentals/{id}/renew`     | `{ "dias": 7 }` → **201** com o carrinho (a renovação entra nele)                                                                |
| `POST /api/library/{jogo_id}/play` | **200** `{ jogo, iniciado_em }` com acesso                                                                                       |
| `GET /api/library`                 | Devolve `{ comprados, alugados }`                                                                                                |
| `GET /api/games/{id}`              | Com login, traz `aluguel_atual` (`null` ou `{ id, status, vence_em }`)                                                           |

- Sem login, todas respondem **401**.
- `vence_em` e as datas de início saem como instante ISO. O dia de início das regras é o de Brasília.
- **Validação → 422**, com o campo errado: `dias` fora de 3/7/14, `inicio` com formato inválido ou fora de hoje até hoje + 30.
- `PATCH` numa renovação aceita só `dias`.

### Mensagens e status de erro

| Situação                                            | Status               | Mensagem                                                   |
| --------------------------------------------------- | -------------------- | ---------------------------------------------------------- |
| Aluguel de jogo comprado                            | 409                  | "Você já tem este jogo."                                   |
| Aluguel novo com aluguel ativo ou agendado          | 409                  | "Você já aluga este jogo. Use a renovação."                |
| Aluguel de jogo incluso na assinatura               | 409                  | "Este jogo está incluso na sua assinatura."                |
| Jogo no carrinho (qualquer tipo)                    | 409                  | "Este jogo já está no carrinho."                           |
| `PATCH` em item de compra                           | 409                  | "Só aluguéis têm período."                                 |
| `PATCH` com `inicio` numa renovação                 | 409                  | "A renovação não tem data de início."                      |
| Início antes de hoje                                | 422 (campo `inicio`) | "A data de início não pode ser no passado."                |
| Início depois de hoje + 30                          | 422 (campo `inicio`) | "Escolha um início em até 30 dias."                        |
| `dias` fora de 3, 7 ou 14                           | 422 (campo `dias`)   | "Escolha 3, 7 ou 14 dias."                                 |
| Data com formato inválido                           | 422 (campo `inicio`) | "Data inválida."                                           |
| `PATCH` sem `dias` nem `inicio`                     | 422 (campo `dias`)   | "Informe dias ou inicio."                                  |
| Cupom num carrinho sem compra                       | 422                  | "Este cupom não vale para aluguéis."                       |
| Início que passou, no checkout                      | 409 (com `carrinho`) | "A data de início de um aluguel já passou. Escolha outra." |
| Renovação passa do limite                           | 409                  | "A renovação passaria do limite de 60 dias."               |
| Renovar aluguel expirado (rota, checkout ou Pix)    | 409                  | "Este aluguel expirou. Alugue de novo."                    |
| Aluguel inexistente ou de outra sessão              | 404                  | "Aluguel não encontrado."                                  |
| "Jogar" com aluguel agendado                        | 403                  | "Seu aluguel começa em DD/MM/AAAA."                        |
| "Jogar" com aluguel expirado                        | 403                  | "Seu aluguel expirou."                                     |
| "Jogar" jogo que não está na biblioteca nem alugado | 404                  | "Este jogo não está na sua biblioteca."                    |

As mensagens do carrinho, do cupom e do Pix da Etapa 3 continuam valendo.

## Critérios de aceite

- **Dado** o `qa_user`, **quando** abro a aba "Alugados" da `/biblioteca`, **então** vejo Noite sem Lua `ativo` ("Faltam 2 dias") e Reino de Quartzo `expirado` ("Expirou em" a data de 2 dias antes de hoje).
- **Dado** uma conta nova do cadastro, **quando** abro a aba "Alugados", **então** vejo "Você ainda não alugou jogos".
- **Dado** hoje 05/12, **quando** alugo por 3 dias com início 05/12, **então** o painel mostra "Vence em 08/12/2026 às 00:00".
- **Dado** o início 30/12, **quando** alugo por 3 dias, **então** o vencimento é às 00:00 de 02/01 do ano seguinte.
- **Dado** o campo de início, **quando** digito uma data de ontem, **então** vejo "A data de início não pode ser no passado.".
- **Dado** o campo de início, **quando** digito uma data 31 dias à frente, **então** vejo "Escolha um início em até 30 dias.".
- **Dado** o campo de início, **quando** digito "31/02/2026" ou texto, **então** vejo "Data inválida.".
- **Dado** o painel sem período marcado, **quando** adiciono ao carrinho, **então** vejo "Escolha o período." e nada entra no carrinho.
- **Dado** o calendário aberto, **quando** uso as setas, Enter e Esc, **então** o foco anda pelos dias, Enter escolhe o dia e Esc fecha; dias fora de hoje até hoje + 30 são anunciados como indisponíveis.
- **Dado** `POST /api/cart/items` com `dias` 5, **quando** envio, **então** recebo 422 no campo `dias` com "Escolha 3, 7 ou 14 dias.".
- **Dado** `POST /api/cart/items` com `inicio` de ontem, **quando** envio, **então** recebo 422 no campo `inicio`.
- **Dado** um jogo da biblioteca, **quando** peço o aluguel dele, **então** recebo 409 "Você já tem este jogo.".
- **Dado** uma assinatura `ativa` que inclui o jogo, **quando** peço o aluguel dele, **então** recebo 409 "Este jogo está incluso na sua assinatura.".
- **Dado** uma assinatura `ativa` que inclui o jogo e nenhuma compra nem aluguel dele, **quando** uso "Jogar", **então** abro a tela do jogo com o minijogo.
- **Dado** um jogo no carrinho como aluguel, **quando** tento comprá-lo ou alugá-lo de novo, **então** recebo 409 "Este jogo já está no carrinho.".
- **Dado** um jogo com aluguel ativo, **quando** peço um aluguel novo, **então** recebo 409 "Você já aluga este jogo. Use a renovação.".
- **Dado** um item de compra no carrinho, **quando** faço `PATCH` nele, **então** recebo 409 "Só aluguéis têm período.".
- **Dado** um aluguel de 14 dias de um jogo em promoção, **quando** vejo o carrinho, **então** o preço é o do período 14, sem promoção.
- **Dado** um carrinho só com aluguéis, **quando** aplico `BEMVINDO10`, **então** recebo 422 "Este cupom não vale para aluguéis.".
- **Dado** um carrinho com uma compra de R$ 100,00 sem promoção e um aluguel, **quando** aplico `BEMVINDO10`, **então** o desconto é R$ 10,00 (só sobre a compra).
- **Dado** um aluguel no carrinho com início hoje, **quando** avanço o relógio 1 dia e pago, **então** recebo 409 "A data de início de um aluguel já passou. Escolha outra." e nenhum pedido é criado.
- **Dado** o cartão `4111 1111 1111 1111`, **quando** pago um aluguel com início hoje, **então** o pedido fica `pago` e o aluguel fica `ativo`.
- **Dado** um aluguel pago com início daqui a 3 dias, **quando** o leio, **então** o status é `agendado`; **quando** avanço o relógio 3 dias, **então** é `ativo`.
- **Dado** um aluguel de 3 dias com início hoje, **quando** avanço o relógio até 00:00 do dia seguinte ao terceiro dia, **então** o status é `expirado` e `dias_restantes` é 0.
- **Dado** um aluguel ativo no último dia, **quando** abro a aba "Alugados", **então** vejo "Último dia" e `dias_restantes` vale 1.
- **Dado** um aluguel de Pix aguardando, **quando** consulto `GET /api/rentals`, **então** o aluguel ainda não existe; depois de "Simular pagamento", ele existe.
- **Dado** um aluguel ativo que vence às 00:00 de 08/12, **quando** renovo 7 dias e pago, **então** ele passa a vencer às 00:00 de 15/12 e o histórico mostra os dois pedidos.
- **Dado** um aluguel cujo último dia coberto ficaria depois de hoje + 60, **quando** renovo, **então** recebo 409 "A renovação passaria do limite de 60 dias.".
- **Dado** um aluguel expirado, **quando** tento renová-lo, **então** recebo 409 "Este aluguel expirou. Alugue de novo.".
- **Dado** uma renovação no carrinho, **quando** o aluguel vence e eu pago, **então** recebo 409 "Este aluguel expirou. Alugue de novo." e nenhum pedido é criado.
- **Dado** uma renovação com `PATCH` e `inicio`, **quando** envio, **então** recebo 409 "A renovação não tem data de início.".
- **Dado** um aluguel ativo, **quando** compro o mesmo jogo, **então** o aluguel fica `encerrado` ("Comprado em") e o jogo aparece em "Comprados".
- **Dado** um aluguel ativo, **quando** uso "Jogar", **então** abro a tela do jogo com o minijogo.
- **Dado** um aluguel expirado, **quando** uso `POST /api/library/{jogo_id}/play`, **então** recebo 403 "Seu aluguel expirou.".
- **Dado** um aluguel agendado, **quando** uso `POST /api/library/{jogo_id}/play`, **então** recebo 403 "Seu aluguel começa em DD/MM/AAAA.".
- **Dado** um jogo que não é meu nem alugado, **quando** uso `POST /api/library/{jogo_id}/play`, **então** recebo 404 "Este jogo não está na sua biblioteca.".
- **Dado** o id de um aluguel de outra sessão, **quando** o consulto, **então** recebo 404 "Aluguel não encontrado.".
- **Dado** `GET /api/library`, **quando** leio a resposta, **então** ela é `{ comprados, alugados }`.
- **Dado** o `GET /api/games/{id}` com login e aluguel ativo, **quando** leio a resposta, **então** `aluguel_atual` traz `id`, `status` e `vence_em`; sem aluguel ativo ou agendado, é `null`.
- **Dado** um pedido com aluguel pago, **quando** leio a caixa de e-mail do comprador, **então** o "Pedido GB-XXXX confirmado" lista o aluguel com período e datas.
- **Dado** o reset dos dados de teste, **quando** abro `/biblioteca`, **então** os aluguéis iniciais voltam, com as datas calculadas pelo relógio da sessão.
