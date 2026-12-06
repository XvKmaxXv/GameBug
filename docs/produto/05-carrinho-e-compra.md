# Carrinho e compra

Esta página define o carrinho, os cupons, o checkout (cartão e Pix), os pedidos e a biblioteca. Tudo aqui exige **login**. Os itens de **aluguel** (período, datas, renovação) estão descritos em [Aluguel](06-aluguel). Os pagamentos são fictícios: nenhum dinheiro nem cartão de verdade é usado.

## Biblioteca inicial

- Todos os **usuários de teste** pré-cadastrados começam com os mesmos **2 jogos comprados**: **Torres de Cristal** (`torres-de-cristal`) e **Arena de Gelo** (`arena-de-gelo`). Nenhum dos dois está em promoção.
- O estado inicial vem com **3 pedidos pagos** no histórico, datados antes do início da sessão: **GB-0001** (Torres de Cristal, 30 dias antes), **GB-0002** (Arena de Gelo, 10 dias antes) e **GB-0003** (dois aluguéis, 5 dias antes do dia de hoje da sessão: Reino de Quartzo por 3 dias, já expirado, e Noite sem Lua por 7 dias, ativo, vencendo em 2 dias; veja [Aluguel](06-aluguel)). Cada um foi pago com o **cartão final 1111, em 1x**, e o e-mail do comprador é `<username>@exemplo.test`. O **próximo pedido é o GB-0004**.
- **Contas criadas em "Criar conta"** começam com a biblioteca vazia e sem pedidos: o primeiro pedido delas é o **GB-0001**.
- O número do pedido é sequencial na sessão e **um pedido recusado também consome um número**.
- O **reset dos dados de teste** (`POST /api/test/reset`) volta a este estado e esvazia o carrinho.

## Carrinho (`/carrinho`)

- Cada jogo entra **uma vez só**, como **compra** ou como **aluguel**, e o carrinho tem no máximo **10 itens** (compras e aluguéis juntos). O item de aluguel leva `tipo: "aluguel"`, `dias` e `inicio`; o de compra é o padrão.
- **Item de aluguel:** mostra "Aluguel", o período e as datas, e dá para trocar o período e o início no carrinho. O preço é o do período, **sem promoção**, e entra no subtotal e no total.
- O **preço de cada item** é o vigente no relógio da sessão: o promocional, se a promoção estiver ativa. Nos itens em promoção, a tela mostra o preço original riscado.
- **Totais:** `subtotal` (soma dos preços vigentes), `desconto_cupom` e `total`.
- **Carrinho vazio:** a tela mostra "Seu carrinho está vazio" e um link para `/jogos`.
- **Cabeçalho:** com login, aparece o ícone do carrinho com a **quantidade de itens**. Ela atualiza na hora ao adicionar ou remover.
- **Detalhe do jogo:** o botão "Comprar" adiciona ao carrinho, com o aviso "Adicionado ao carrinho" e o link "Ver carrinho".
  - Se o jogo já está no carrinho, o botão vira "No carrinho" (desativado).
  - Se o jogo já está na biblioteca, vira "Na sua biblioteca" (desativado).
  - Sem login, "Comprar" leva ao login e volta para o jogo.
  - "Alugar" abre o painel de aluguel, descrito em [Aluguel](06-aluguel).
- **`na_biblioteca`:** `GET /api/games/{id}` devolve `na_biblioteca` (`true` ou `false`). É `true` quando o jogo está na biblioteca da sessão e **sempre `false` sem login**.

## Cupons

| Código       | Efeito               | Regra                                               |
| ------------ | -------------------- | --------------------------------------------------- |
| `BEMVINDO10` | 10% de desconto      | Sem restrição                                       |
| `MENOS20`    | R$ 20,00 de desconto | Só quando a base do cupom for **R$ 100,00 ou mais** |
| `VERAO2025`  | Nenhum               | Expirado: "Este cupom expirou."                     |
| `UMAVEZ`     | 15% de desconto      | Vale em **um pedido pago por sessão**               |

- **Um cupom por carrinho.** Aplicar outro troca o anterior.
- **O cupom não acumula com promoção.** A **base do cupom** é a soma só dos itens de **compra sem promoção**. Se todas as compras estão em promoção, o cupom é recusado.
- **O cupom não vale para aluguel:** os aluguéis nunca entram na base. Carrinho só com aluguéis → **422** "Este cupom não vale para aluguéis.".
- O desconto percentual é calculado **uma vez sobre a base**, arredondado para o centavo mais próximo (meio centavo arredonda para cima). O desconto nunca passa da base.
- O código é aceito **sem diferenciar maiúsculas de minúsculas e ignorando espaços nas pontas**: `bemvindo10` vale.
- **`UMAVEZ`** é consumido quando um pedido com ele fica **pago**. Aplicar, remover e aplicar de novo antes de pagar continua valendo. Pedido recusado ou Pix expirado **não** consome o cupom.
- **O cupom é reavaliado em toda resposta do carrinho.** Se a regra deixar de valer (item removido, `MENOS20` abaixo de R$ 100,00, promoção que passa a valer e tira o item da base), o cupom sai do carrinho, e o carrinho mostra o motivo **uma vez**, no campo `aviso_cupom`: na resposta da ação que tirou o cupom (adicionar, remover ou ler o carrinho), ou na próxima leitura, se a mudança veio de fora, como o relógio.
- **Carrinho vazio:** aplicar um cupom com o carrinho vazio → **409** "Seu carrinho está vazio.". Esvaziar o carrinho com um cupom aplicado tira o cupom, e `aviso_cupom` traz "Seu carrinho está vazio.".
- Se o cupom novo for recusado, o cupom que já estava aplicado continua.
- Na tela: o campo "Cupom" com o botão "Aplicar". Com o cupom aplicado, aparecem o código, o desconto e "Remover".

## Checkout (`/checkout`)

- Só abre com o carrinho não vazio. Senão, volta ao carrinho.
- O **resumo** mostra os itens e os totais, iguais aos do carrinho.
- O aviso "Ambiente de treino: use só dados fictícios." aparece acima do formulário.

### Dados do comprador

Todos obrigatórios.

| Campo         | Regra                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------------- |
| Nome completo | 3 a 100 caracteres, com pelo menos duas palavras                                                     |
| CPF           | Máscara `000.000.000-00` e dígitos verificadores válidos. CPF com todos os dígitos iguais é inválido |
| E-mail        | Formato válido. É para ele que vão os e-mails do pedido                                              |

### Forma de pagamento

Em radio: "Cartão de crédito" ou "Pix".

| Campo do cartão | Regra                                                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Número          | 16 dígitos, máscara `0000 0000 0000 0000` e número de cartão válido (algoritmo de Luhn)                                                         |
| Nome no cartão  | 3 a 50 caracteres                                                                                                                               |
| Validade        | `MM/AA`, mês de 01 a 12 e **não vencida**. O cartão vale até o **último dia do mês** da validade, no relógio da sessão e no horário de Brasília |
| CVV             | 3 dígitos                                                                                                                                       |
| Parcelas        | Lista suspensa de **1x a 6x sem juros**, com parcela mínima de **R$ 10,00**: só aparecem as opções que respeitam o mínimo                       |

- O valor de cada parcela é o total dividido. Os **centavos que sobram vão na primeira parcela**.
- Validade vencida → **422** no campo `pagamento.validade`: "Cartão vencido.".

### Cartões mágicos

| Número                       | Resultado                                    |
| ---------------------------- | -------------------------------------------- |
| `4111 1111 1111 1111`        | Aprovado                                     |
| `4000 0000 0000 0002`        | Recusado: "Pagamento recusado pelo emissor." |
| `4000 0000 0000 9995`        | Recusado: "Saldo insuficiente."              |
| Qualquer outro número válido | Aprovado                                     |

### Pagar

- **Erros do formulário** aparecem ao lado de cada campo e são anunciados ao leitor de tela. O primeiro campo com erro recebe o foco ao tentar pagar.
- **"Pagar"** fica desativado e mostra "Processando..." enquanto o pedido é enviado.
- **Preço mudou:** a tela envia o total que mostrou (`total_esperado`). Se o servidor calcular outro (por exemplo, uma promoção venceu no relógio), responde **409** "Os preços mudaram. Confira o novo total." com os totais novos. A tela atualiza o resumo e **não cria pedido**.
- **Cartão aprovado:** o pedido fica **pago**, o carrinho esvazia, as compras entram na biblioteca e os aluguéis são criados, e a tela vai para `/pedidos/{id}` com "Compra concluída".
- **Cartão recusado:** **402** com a mensagem do cartão. O pedido fica **recusado** no histórico, o carrinho **continua igual** e a tela mostra o erro para tentar de novo.
- **Pix:** o pedido fica **aguardando pagamento**, o carrinho esvazia e a tela vai para `/pedidos/{id}`.
- **Renovação no meio do checkout:** se o token expirar durante o pagamento, o site renova sozinho e a compra conclui **uma vez só**.

## Pix

- O pedido mostra um **código Pix "copia e cola" fictício**, com o botão "Copiar", e o prazo: **30 minutos** no relógio da sessão.
- O botão **"Simular pagamento"** confirma o Pix: o pedido fica **pago**, as compras entram na biblioteca, os aluguéis são criados e o `UMAVEZ`, se usado, é consumido.
- Passado o prazo, o pedido vira **expirado** (calculado na leitura, pelo relógio da sessão). Simular o pagamento de um Pix expirado é recusado.
- Enquanto um Pix aguarda, os jogos dele **não podem entrar em outro carrinho**.
- Confirmar o Pix de um pedido pago com cartão é recusado.
- **Jogo que a sessão já tem:** o Pix vencido não segura o jogo, então ele pode voltar ao carrinho e ser pago; se o relógio for reiniciado (`POST /api/test/clock/reset`), o Pix antigo reabre. Confirmar um Pix com um jogo que já está na biblioteca é recusado (**409** "Você já tem este jogo."), e o checkout de um carrinho com um jogo que já está na biblioteca também (409, mesma mensagem). Assim, um jogo nunca é pago duas vezes.
- Dois Pix aguardando com `UMAVEZ`: só o primeiro a ser confirmado vale. Confirmar o segundo é recusado (409 "Você já usou este cupom."), e ele continua aguardando pagamento até vencer.

## Pedidos (`/pedidos` e `/pedidos/{id}`)

- **Lista:** número do pedido, data, quantidade de itens, total e status, do mais novo para o mais antigo.
- **Detalhe:** itens com o preço pago (e o original, se havia promoção; o item de aluguel mostra "Aluguel — 7 dias, de DD/MM/AAAA a DD/MM/AAAA"), subtotal, cupom e desconto, total, forma de pagamento (cartão com os 4 últimos dígitos e as parcelas, ou Pix) e status.

| Status                 | Significado                                                              |
| ---------------------- | ------------------------------------------------------------------------ |
| `pago`                 | Pagamento aprovado; as compras estão na biblioteca e os aluguéis criados |
| `aguardando_pagamento` | Pix criado e dentro do prazo                                             |
| `recusado`             | Cartão recusado                                                          |
| `expirado`             | Pix vencido sem pagamento                                                |

- O **número do pedido** é legível e sequencial na sessão, como `GB-0003`. O `id` da API é outro (uuid).
- Pedido de outra sessão → **404**, como se não existisse.

## Biblioteca (`/biblioteca`)

- A página tem duas abas: **"Comprados"** e **"Alugados"** (descrita em [Aluguel](06-aluguel)).
- **Comprados:** capa, nome e data da compra. Cada jogo leva ao detalhe. A API (`GET /api/library`) devolve do mais novo para o mais antigo; a tela abre por nome (A–Z), com a ordenação descrita em [Área do usuário](08-area-do-usuario.md).
- Aba "Comprados" vazia: "Você ainda não tem jogos" e um link para `/jogos`.

## Lista de desejos

Quando um pedido é **pago** (cartão aprovado ou Pix confirmado), os jogos comprados nele saem da [lista de desejos](08-area-do-usuario). Aluguel não tira o jogo da lista. Pedido recusado, Pix aguardando ou expirado também não.

## E-mails

Os dois e-mails do pedido estão descritos na [caixa de e-mail](03-caixa-de-email). O destinatário é o e-mail digitado no checkout.

## API

Tags "Carrinho e Checkout" e "Biblioteca" no Swagger (as rotas de aluguel estão na tag "Aluguel", em [Aluguel](06-aluguel)).

| Rota                                | O que faz                                                                                                                                                                                 |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/cart`                     | Carrinho com itens, totais, cupom e `aviso_cupom`                                                                                                                                         |
| `POST /api/cart/items`              | `{ "jogo_id": ... }` (compra) ou `{ "jogo_id", "tipo": "aluguel", "dias", "inicio" }` → **201** com o carrinho                                                                            |
| `DELETE /api/cart/items/{jogo_id}`  | Remove o item → **200** com o carrinho                                                                                                                                                    |
| `POST /api/cart/coupon`             | `{ "codigo": "..." }` → **200** com o carrinho                                                                                                                                            |
| `DELETE /api/cart/coupon`           | Remove o cupom → **200** com o carrinho                                                                                                                                                   |
| `POST /api/checkout`                | Cabeçalho `Idempotency-Key` obrigatório (sem ele, **422**). Corpo: comprador, pagamento e `total_esperado` → **201** com o pedido. A mesma chave de novo → **200** com o **mesmo pedido** |
| `GET /api/orders`                   | Histórico de pedidos                                                                                                                                                                      |
| `GET /api/orders/{id}`              | Detalhe do pedido                                                                                                                                                                         |
| `POST /api/orders/{id}/pix/confirm` | "Simular pagamento" → **200** com o pedido                                                                                                                                                |
| `GET /api/library`                  | `{ comprados, alugados }`: os jogos comprados e os aluguéis (a lista de comprados era a resposta inteira antes da Etapa 4)                                                                |

Sem login, todas respondem **401**. Dinheiro sai em reais, com 2 casas decimais.

### Mensagens e status de erro

| Situação                                       | Status                           | Mensagem                                              |
| ---------------------------------------------- | -------------------------------- | ----------------------------------------------------- |
| Jogo já no carrinho (compra ou aluguel)        | 409                              | "Este jogo já está no carrinho."                      |
| Jogo já na biblioteca                          | 409                              | "Você já tem este jogo."                              |
| Carrinho cheio                                 | 409                              | "O carrinho aceita no máximo 10 jogos."               |
| Jogo num Pix aguardando                        | 409                              | "Este jogo está num pedido aguardando pagamento."     |
| Jogo inexistente                               | 404                              | "Jogo não encontrado."                                |
| Item fora do carrinho                          | 404                              | "Este jogo não está no carrinho."                     |
| Cupom inexistente                              | 422                              | "Cupom inválido."                                     |
| Cupom expirado                                 | 422                              | "Este cupom expirou."                                 |
| Só itens em promoção                           | 422                              | "Este cupom não vale para jogos em promoção."         |
| Só aluguéis no carrinho                        | 422                              | "Este cupom não vale para aluguéis."                  |
| `MENOS20` abaixo do mínimo                     | 422                              | "Este cupom vale para compras a partir de R$ 100,00." |
| `UMAVEZ` já usado                              | 409                              | "Você já usou este cupom."                            |
| Carrinho vazio no checkout ou ao aplicar cupom | 409                              | "Seu carrinho está vazio."                            |
| Total mudou                                    | 409                              | "Os preços mudaram. Confira o novo total."            |
| Cartão recusado                                | 402                              | "Pagamento recusado pelo emissor."                    |
| Saldo insuficiente                             | 402                              | "Saldo insuficiente."                                 |
| Pix expirado                                   | 409                              | "Este Pix expirou."                                   |
| Confirmar Pix de pedido por cartão             | 409                              | "Este pedido não é Pix."                              |
| Validade vencida                               | 422 (campo `pagamento.validade`) | "Cartão vencido."                                     |
| Pedido inexistente ou de outra sessão          | 404                              | "Pedido não encontrado."                              |

Dados inválidos do formulário (nome, CPF, e-mail, número, nome no cartão, validade, CVV, parcelas) → **422**, com o campo errado.

## Critérios de aceite

- **Dado** o login com o `qa_user`, **quando** abro `/biblioteca`, **então** vejo Torres de Cristal e Arena de Gelo.
- **Dado** uma conta nova do cadastro, **quando** abro a aba "Comprados" da `/biblioteca`, **então** vejo "Você ainda não tem jogos".
- **Dado** um jogo que já está no carrinho, **quando** tento adicioná-lo de novo, **então** recebo 409 "Este jogo já está no carrinho.".
- **Dado** um jogo da biblioteca, **quando** tento adicioná-lo ao carrinho, **então** recebo 409 "Você já tem este jogo." e o detalhe mostra "Na sua biblioteca".
- **Dado** um carrinho com 10 jogos, **quando** adiciono o 11º, **então** recebo 409 "O carrinho aceita no máximo 10 jogos.".
- **Dado** o carrinho com um jogo de R$ 100,00 sem promoção, **quando** aplico `bemvindo10`, **então** o desconto é R$ 10,00 e o total é R$ 90,00.
- **Dado** um carrinho com um jogo de R$ 100,00 sem promoção e um jogo em promoção, **quando** aplico `BEMVINDO10`, **então** o desconto é calculado só sobre os R$ 100,00.
- **Dado** um carrinho só com jogos em promoção, **quando** aplico um cupom válido, **então** recebo 422 "Este cupom não vale para jogos em promoção.".
- **Dado** `MENOS20` aplicado, **quando** uma remoção deixa a base abaixo de R$ 100,00, **então** o cupom sai e `aviso_cupom` traz o motivo uma vez: na resposta da ação que tirou o cupom, ou na próxima leitura se a mudança veio de fora, como o relógio.
- **Dado** um cupom aplicado, **quando** aplico um código recusado, **então** recebo o erro e o cupom anterior continua.
- **Dado** um pedido pago com `UMAVEZ`, **quando** aplico `UMAVEZ` de novo, **então** recebo 409 "Você já usou este cupom.".
- **Dado** um pedido recusado com `UMAVEZ`, **quando** aplico `UMAVEZ` de novo, **então** o cupom é aceito.
- **Dado** o total R$ 100,00 em 3x, **quando** vejo as parcelas, **então** são R$ 33,34, R$ 33,33 e R$ 33,33.
- **Dado** um total de R$ 25,00, **quando** abro as parcelas, **então** só aparecem 1x e 2x.
- **Dado** o cartão `4111 1111 1111 1111` válido, **quando** pago, **então** o pedido fica `pago`, o carrinho esvazia, as compras entram na biblioteca e os aluguéis são criados.
- **Dado** o cartão `4000 0000 0000 0002`, **quando** pago, **então** recebo 402 "Pagamento recusado pelo emissor.", o pedido fica `recusado` e o carrinho continua igual.
- **Dado** o cartão `4000 0000 0000 9995`, **quando** pago, **então** recebo 402 "Saldo insuficiente.".
- **Dado** um cartão com validade no mês atual do relógio da sessão, **quando** pago, **então** o cartão vale; com validade do mês anterior, recebo 422 "Cartão vencido." no campo `pagamento.validade`.
- **Dado** que uma promoção venceu no relógio depois de eu abrir o checkout, **quando** pago, **então** recebo 409 "Os preços mudaram. Confira o novo total." e nenhum pedido é criado.
- **Dado** a mesma `Idempotency-Key` enviada duas vezes, **quando** a segunda chega, **então** recebo 200 com o mesmo pedido, sem segunda cobrança.
- **Dado** um checkout sem `Idempotency-Key`, **quando** envio, **então** recebo 422.
- **Dado** o pagamento por Pix, **quando** o pedido é criado, **então** ele fica `aguardando_pagamento`, o carrinho esvazia e chega o e-mail "Pague seu Pix: pedido GB-XXXX".
- **Dado** um Pix aguardando, **quando** adiciono um dos seus jogos ao carrinho, **então** recebo 409 "Este jogo está num pedido aguardando pagamento.".
- **Dado** um Pix aguardando, **quando** clico em "Simular pagamento", **então** o pedido fica `pago`, as compras entram na biblioteca, os aluguéis são criados e chega o e-mail "Pedido GB-XXXX confirmado".
- **Dado** um Pix aguardando e o relógio avançado 31 minutos, **quando** abro o pedido, **então** o status é `expirado`, e "Simular pagamento" responde 409 "Este Pix expirou.".
- **Dado** dois Pix aguardando com `UMAVEZ`, **quando** confirmo o primeiro e depois o segundo, **então** o primeiro fica `pago` e o segundo responde 409 "Você já usou este cupom." e continua `aguardando_pagamento`.
- **Dado** um pedido pago com cartão, **quando** tento confirmar o Pix dele, **então** recebo 409 "Este pedido não é Pix.".
- **Dado** o id de um pedido de outra sessão, **quando** o consulto, **então** recebo 404 "Pedido não encontrado.".
- **Dado** o login feito, **quando** adiciono ou removo um jogo, **então** o número no ícone do carrinho muda na hora.
- **Dado** o `qa_user`, **quando** faço um pedido, **então** ele é o **GB-0004** (o GB-0003 é dos aluguéis iniciais).
- **Dado** um carrinho com um aluguel e uma compra, **quando** pago com o cartão `4111 1111 1111 1111`, **então** um pedido só fica `pago`, a compra entra em "Comprados" e o aluguel em "Alugados".
- **Dado** um carrinho só com aluguéis, **quando** aplico um cupom, **então** recebo 422 "Este cupom não vale para aluguéis.".
- **Dado** um carrinho com 10 itens entre compras e aluguéis, **quando** adiciono o 11º, **então** recebo 409 "O carrinho aceita no máximo 10 jogos.".
- **Dado** o login, **quando** leio `GET /api/library`, **então** a resposta é `{ comprados, alugados }`.
