# GameBug — Etapa 3: Carrinho e compra
## Documento de design

> Complementa o design geral (`2026-11-28-site-jogos-qa-design.md`) e os das Etapas 1 e 2, que continuam valendo. Registra as decisões tomadas com o Matheus em 2026-11-29. Onde houver divergência, vale este.

---

## 1. Intenção e porquê

A Etapa 3 entrega a **compra**: carrinho, cupom, checkout com formulário e pagamento simulado (cartão fictício ou Pix), pedidos e a biblioteca com os jogos comprados.

É o fluxo que mais aparece em vaga de QA (e-commerce), e é onde moram os bugs de cálculo, de validação e de concorrência que valem treinar. O Matheus pediu **bugs dos mais variados tipos**. O pacote do `checkout_bug_user` (seção 7) cobre funcional, cálculo, validação, visual, desempenho, intermitente, acessibilidade e API.

O Matheus aprovou as regras da seção 5 e os bugs da seção 7, e delegou todas as decisões técnicas ao construtor.

## 2. Objetivos, não objetivos e anti-objetivos

**Objetivos**
- Carrinho por sessão: adicionar, remover, ver totais, aplicar e remover cupom.
- Checkout com dados do comprador (com máscaras) e pagamento por cartão fictício ou Pix simulado.
- Pedidos com status, histórico e detalhe.
- Biblioteca com os jogos comprados, com estado inicial por usuário.
- E-mails de pedido na caixa simulada.
- Os 12 bugs da seção 7, cada um reproduzível e com teste interno ligado e desligado.
- Documentação oficial (`docs/produto/05-carrinho-e-compra.md`) antes do código, mais o guia de teste e o Swagger atualizados.

**Não objetivos**
- Aluguel (Etapa 4). O botão "Alugar" do detalhe continua **desativado, com "Em breve"**. O carrinho é feito para receber itens de aluguel depois, mas nesta etapa só aceita compra.
- Assinatura (Etapa 5).
- Biblioteca completa com abas e "Jogar" (Etapa 6). Nesta etapa a biblioteca é uma lista só dos comprados.
- Incidentes, como "pagamento fora do ar" (Etapa 7).
- Reembolso e cancelamento de pedido pago.
- As pendências das revisões das Etapas 0 a 2. Ficam para uma etapa de polimento (decisão do Matheus).

**Anti-objetivos**
- Qualquer coisa que pareça um pagamento real. Nenhum dado de cartão é guardado além dos 4 últimos dígitos. O aviso de "dados fictícios" aparece no checkout.
- Um bug que aparece para o `qa_user`, para uma conta do cadastro ou com `BUGS_ENABLED=false`.
- Totais que variam entre execuções para o mesmo carrinho, o mesmo relógio e o mesmo usuário.
- Sessões paralelas vendo o carrinho, os pedidos ou a biblioteca umas das outras.
- Um clique duplo em "Pagar" criando dois pedidos para o `qa_user`.

## 3. Restrições

- Valem todas as regras do `CLAUDE.md` e das etapas anteriores:
  - bugs só em `apps/api/src/bugs/`, consultados por `isActive(alvo, código, env)`;
  - bugs de frontend só por `presentationId`, no módulo `apps/web/src/presentation/`;
  - Problem Details, com validação → 422;
  - Swagger completo e `openapi.json` conferido;
  - `check:bundle` limpo;
  - commits sem atribuição do Claude.
- **Carrinho, checkout, pedidos e biblioteca exigem login** (401 sem sessão). Na tela, "Comprar" sem login leva a `/login?volta=...`.
- Tudo é da **caixa de areia da sessão**. O reset (`POST /api/test/reset`) devolve carrinho, pedidos, biblioteca e uso de cupons ao estado inicial do usuário.
- **Toda data usa o relógio do produto da sessão:** promoções, expiração do Pix, validade do cartão e datas dos pedidos.
- **Dinheiro em centavos inteiros no banco e nos cálculos.** A API devolve reais como `number` com 2 casas (`89.9`), como o catálogo da Etapa 2 (escolha do construtor, para manter a API coerente). A tela formata em reais.

## 4. Abordagens consideradas (escolhas do construtor; o Matheus delegou)

- **Carrinho e pedidos no banco, por sessão, com o total sempre recalculado no servidor (escolhida).** O carrinho guarda só os jogos. Preço, promoção, cupom e totais são calculados a cada leitura, no relógio da sessão. O checkout recalcula de novo e compara com o total que a tela mostrou. O pedido grava uma **cópia** dos preços e descontos do momento da compra.
  - Assim, avançar o relógio para depois de uma promoção muda o carrinho de forma reproduzível, e o pedido antigo não muda.
  - *Descartada:* carrinho guardado no navegador e enviado inteiro no checkout. Não sobrevive a outro navegador. Também tiraria do servidor a decisão sobre os bugs de cálculo, contra o design geral.
  - *Descartada:* gravar no carrinho o preço do momento em que o item entrou. Esconde a mudança de promoção, que é um caso de teste bom.
- **Pagamento simulado por regras fixas e documentadas (escolhida).** Cartões "mágicos" com resultado conhecido, como nos ambientes de teste de gateways reais. O Pix é confirmado por um botão. Não há serviço externo.
- **Chave de idempotência no checkout (escolhida).** A tela gera uma chave por tentativa de pagamento e envia no cabeçalho `Idempotency-Key`. A mesma chave devolve o mesmo pedido. É o jeito de mercado de impedir pedido duplicado, e dá a base do bug intermitente.

## 5. O produto (regras corretas, aprovadas pelo Matheus)

### 5.1 Estado inicial da biblioteca

- **Todos os usuários de teste pré-cadastrados** começam com os mesmos **2 jogos comprados**, de slugs fixos escolhidos pelo construtor. Nenhum dos dois pode estar em promoção.
- **Contas do cadastro** começam com a biblioteca vazia.
- O estado inicial vem com 2 pedidos "pagos" correspondentes no histórico, datados antes do início da sessão. Assim a biblioteca e os pedidos ficam coerentes.
- O reset volta a esse estado.

### 5.2 Carrinho (`/carrinho`)

- Só compra. Cada jogo entra **uma vez só**. Adicionar de novo → **409** "Este jogo já está no carrinho.".
- Jogo que já está na biblioteca não entra → **409** "Você já tem este jogo.".
- Jogo inexistente → **404**.
- No máximo **10 itens** → **409** "O carrinho aceita no máximo 10 jogos.".
- **Preço de cada item:** o vigente no relógio da sessão, que é o promocional se a promoção estiver ativa. A tela mostra o original riscado nos itens em promoção.
- **Totais:** `subtotal` (soma dos preços vigentes), `desconto_cupom` e `total`.
- **Cupom** (seção 5.3): campo "Cupom" com "Aplicar". Aplicado, mostra o código, o desconto e "Remover".
- **Carrinho vazio:** "Seu carrinho está vazio" e link para `/jogos`.
- **Cabeçalho:** quando logado, aparece o ícone do carrinho com a **quantidade de itens**. Ela atualiza na hora ao adicionar ou remover.
- **Detalhe do jogo:** o "Comprar" passa a funcionar e adiciona ao carrinho, com aviso "Adicionado ao carrinho" e link "Ver carrinho". Se o jogo já está no carrinho, o botão vira "No carrinho". Se já está na biblioteca, vira "Na sua biblioteca", desativado.

### 5.3 Cupons

| Código | Efeito | Regra |
| --- | --- | --- |
| `BEMVINDO10` | 10% de desconto | — |
| `MENOS20` | R$ 20,00 de desconto | Só quando a base do cupom for **R$ 100,00 ou mais** |
| `VERAO2025` | — | Expirado: "Este cupom expirou." |
| `UMAVEZ` | 15% de desconto | Vale em **um pedido pago por sessão** |

- **Só um cupom por carrinho.** Aplicar outro troca o anterior.
- **O cupom não acumula com promoção.** A **base do cupom** é a soma só dos itens **sem promoção**. Se todos os itens estão em promoção, o cupom é recusado: "Este cupom não vale para jogos em promoção.".
- O desconto percentual é calculado **uma vez sobre a base**, com arredondamento para o centavo mais próximo (meio centavo arredonda para cima). O desconto nunca passa da base.
- O código é aceito **sem diferenciar maiúsculas e ignorando espaços nas pontas** (` bemvindo10 ` vale).
- Cupom inexistente → **422** "Cupom inválido.".
- O `UMAVEZ` é **consumido quando um pedido com ele fica pago**. Aplicar, remover e aplicar de novo antes de pagar continua valendo. Depois do pedido pago → **409** "Você já usou este cupom.". Um pedido recusado ou Pix expirado não consome o cupom.
- **O cupom é reavaliado a cada leitura do carrinho.** Se a regra deixar de valer (item removido, `MENOS20` abaixo de R$ 100,00, promoção que começa a valer a base), o cupom sai do carrinho, e o carrinho mostra o motivo uma vez (campo `aviso_cupom`).

### 5.4 Checkout (`/checkout`)

- Só abre com carrinho não vazio. Senão, volta ao carrinho.
- **Resumo** dos itens e totais, igual ao carrinho.
- **Dados do comprador**, todos obrigatórios:
  - nome completo: 3 a 100 caracteres, com pelo menos duas palavras;
  - CPF: com máscara `000.000.000-00` e dígitos verificadores válidos. CPF com todos os dígitos iguais é inválido;
  - e-mail: formato válido. É para ele que vão os e-mails do pedido.
- **Forma de pagamento**, em radio: "Cartão de crédito" ou "Pix".
- **Cartão:**
  - número: 16 dígitos com máscara `0000 0000 0000 0000` e verificação de número de cartão válido (algoritmo de Luhn);
  - nome impresso no cartão: 3 a 50 caracteres;
  - validade `MM/AA`: mês de 01 a 12 e **não vencida**. O cartão vale até o último dia do mês da validade, no relógio da sessão;
  - CVV: 3 dígitos;
  - parcelas: lista suspensa de **1x a 6x sem juros**, com parcela mínima de R$ 10,00 (só aparecem as opções que respeitam o mínimo). O valor de cada parcela é o total dividido, e os centavos que sobram vão na **primeira** parcela.
- **Cartões mágicos** (documentados no guia de teste):

| Número | Resultado |
| --- | --- |
| `4111 1111 1111 1111` | Aprovado |
| `4000 0000 0000 0002` | Recusado: "Pagamento recusado pelo emissor." |
| `4000 0000 0000 9995` | Recusado: "Saldo insuficiente." |
| Qualquer outro número válido | Aprovado |

- **Erros do formulário** aparecem ao lado de cada campo e são anunciados ao leitor de tela. O primeiro campo com erro recebe o foco ao tentar pagar.
- **"Pagar"** fica desativado e mostra "Processando..." enquanto o pedido é enviado.
- **Preço mudou:** a tela envia o total que mostrou. Se o servidor calcular outro (por exemplo, uma promoção venceu no relógio), responde **409** "Os preços mudaram. Confira o novo total." com os totais novos. A tela atualiza o resumo e não cria pedido.
- **Resultados:**
  - cartão aprovado → pedido **pago**. O carrinho esvazia, os jogos entram na biblioteca e a tela vai para `/pedidos/{id}` com "Compra concluída".
  - cartão recusado → **402** com a mensagem do cartão. O pedido fica **recusado** no histórico, o carrinho **continua igual** e a tela mostra o erro para tentar de novo.
  - Pix → pedido **aguardando pagamento**. O carrinho esvazia e a tela vai para `/pedidos/{id}`.
- O aviso "Ambiente de treino: use só dados fictícios." aparece acima do formulário.
- **Renovação no meio do checkout:** se o token expirar durante o pagamento, o site renova sozinho e a compra conclui uma vez só (a chave de idempotência garante).

### 5.5 Pix

- O pedido mostra um **código Pix "copia e cola" fictício**, com botão "Copiar", e o prazo: **30 minutos** no relógio da sessão.
- O botão **"Simular pagamento"** confirma o Pix: o pedido vira **pago**, os jogos entram na biblioteca e o `UMAVEZ` é consumido.
- Depois do prazo, o pedido vira **expirado** (calculado na leitura, pelo relógio). Simular o pagamento de um Pix expirado → **409** "Este Pix expirou.".
- Enquanto um Pix aguarda, os jogos dele **não podem entrar em outro carrinho** → **409** "Este jogo está num pedido aguardando pagamento.".

### 5.6 Pedidos (`/pedidos` e `/pedidos/{id}`)

- **Lista:** número do pedido, data, quantidade de jogos, total e status, do mais novo para o mais antigo.
- **Detalhe:** itens com o preço pago (e o original, se havia promoção), subtotal, cupom e desconto, total, forma de pagamento (cartão com os 4 últimos dígitos e as parcelas, ou Pix) e status.
- **Status:** `pago`, `aguardando_pagamento`, `recusado`, `expirado`.
- O número do pedido é legível e sequencial na sessão, como `GB-0003`. O `id` da API é outro (uuid).
- Pedido de outra sessão → **404**, como se não existisse.

### 5.7 Biblioteca (`/biblioteca`)

- Lista dos jogos comprados: capa, nome e data da compra, por data da compra, do mais novo para o mais antigo. Cada jogo leva ao detalhe.
- Vazia: "Você ainda não tem jogos" e link para `/jogos`.

### 5.8 E-mails

| Assunto | Quando chega | Conteúdo |
| --- | --- | --- |
| **Pedido GB-XXXX confirmado** | Pedido pago (cartão ou Pix) | Itens, total, forma de pagamento e link para o pedido |
| **Pague seu Pix: pedido GB-XXXX** | Pedido Pix criado | Código copia e cola, total, prazo e link para o pedido |

- O destinatário é o e-mail digitado no checkout. A data segue o relógio da sessão.
- O guia de teste repete a dica de usar um e-mail único por teste, já que a caixa é por destinatário.

### 5.9 API (tag "Carrinho e Checkout", mais "Biblioteca")

| Rota | O que faz |
| --- | --- |
| `GET /api/cart` | Carrinho com itens, totais, cupom e `aviso_cupom` |
| `POST /api/cart/items` | `{ jogo_id }` → **201** com o carrinho |
| `DELETE /api/cart/items/{jogo_id}` | Remove → **200** com o carrinho. Item fora do carrinho → **404** |
| `POST /api/cart/coupon` | `{ codigo }` → **200** com o carrinho |
| `DELETE /api/cart/coupon` | Remove o cupom → **200** com o carrinho |
| `POST /api/checkout` | Cabeçalho `Idempotency-Key` obrigatório (422 sem ele). Corpo: comprador, pagamento e `total_esperado`. → **201** com o pedido. A mesma chave de novo → **200** com o mesmo pedido |
| `GET /api/orders` / `GET /api/orders/{id}` | Histórico e detalhe |
| `POST /api/orders/{id}/pix/confirm` | "Simular pagamento" → **200** com o pedido |
| `GET /api/library` | Jogos comprados |

- O `PATCH` de item previsto no design geral fica para a Etapa 4. Ele só faz sentido para o período de aluguel.
- Carrinho vazio no checkout → **409** "Seu carrinho está vazio.".

## 6. Localizadores (registro interno)

| Tela | Classificação |
| --- | --- |
| `/carrinho` | com `data-testid` |
| `/checkout` | sem nada (só rótulos e papéis acessíveis) |
| `/pedidos`, `/pedidos/{id}` | com `data-testid` |
| `/biblioteca` | sem nada |

## 7. Bugs da área (aprovados pelo Matheus)

Todos são de escopo `sessao`, entram no **pacote `checkout`** (os 12) e no sorteio do `chaos_user`.

| Código interno | Tipo | O que acontece |
| --- | --- | --- |
| `CHK_CUPOM_ACUMULA_PROMO` | cálculo (API) | A base do cupom inclui os itens em promoção: o desconto sai maior, e o cupom não é recusado num carrinho só de promoções |
| `CHK_TOTAL_CENTAVO` | cálculo (API) | O desconto percentual é calculado item a item e **truncado**, em vez de uma vez sobre a base com arredondamento. Em certos carrinhos o total sai 1 centavo acima do certo. O gabarito documenta um carrinho que mostra |
| `CHK_ACEITA_JOGO_COMPRADO` | funcional (API) | Um jogo da biblioteca entra no carrinho, e o pagamento conclui e cobra de novo |
| `CHK_UMAVEZ_REUTILIZAVEL` | funcional (API) | O `UMAVEZ` vale de novo num segundo pedido pago |
| `CHK_VALIDADE_PASSADA` | validação (API e frontend) | Cartão com validade no passado é aceito: a tela não acusa o erro e a API aprova. Mês fora de 01–12 continua sendo recusado |
| `CHK_CUPOM_CAIXA_ESPACO` | validação (API) | O código só é aceito exatamente em maiúsculas e sem espaços: `bemvindo10` e `BEMVINDO10 ` dão "Cupom inválido." |
| `CHK_CONTADOR_DESATUALIZADO` | visual (frontend) | Depois de remover um item, o número do ícone do carrinho não diminui até recarregar a página. Adicionar continua atualizando |
| `CHK_CUPOM_LENTO` | desempenho (API e frontend) | `POST /api/cart/coupon` responde depois de 8 s, e o botão "Aplicar" não mostra "Aplicando..." nem fica desativado nesse tempo |
| `CHK_PAGAMENTO_DUPLICADO` | intermitente (API e frontend) | O "Pagar" não fica desativado durante o envio, e a tela gera uma chave de idempotência nova a cada clique. Na 2ª, 4ª... tentativa de pagamento da sessão, a API cria **dois pedidos pagos** quando recebe dois envios em sequência |
| `CHK_ERROS_SEM_ANUNCIO` | acessibilidade (frontend) | Os erros do formulário de checkout aparecem na tela, mas não são ligados aos campos nem anunciados ao leitor de tela, e o foco não vai para o primeiro erro |
| `CHK_STATUS_201_VIRA_200` | api | `POST /api/checkout` responde **200** em vez de **201** ao criar o pedido |
| `CHK_PEDIDO_SEM_DESCONTO` | api | `GET /api/orders/{id}` vem sem o campo `desconto_cupom`. A lista e a tela continuam certas (a tela do detalhe calcula pelo subtotal e pelo total) |

- **Nota da decisão do Matheus:** na conversa, o bug do `UMAVEZ` foi descrito como "volta a valer depois que você remove o cupom". Pela regra da seção 5.3, remover antes de pagar **não** consome o cupom, então o bug ficou definido como "vale num segundo pedido pago".
- **Como o `CHK_PAGAMENTO_DUPLICADO` funciona (escolha do construtor, vinda da revisão):**
  - o contador conta os **pedidos pagos por cartão** criados na sessão. Fica gravado na sessão, como os contadores da Etapa 2, e o reset o zera;
  - quando o pedido criado é o 2º, 4º..., o carrinho **não esvazia na hora**: fica intacto por **3 segundos** (hora real). Um segundo `POST /api/checkout` com chave nova nesse intervalo acha o carrinho e cria **outro pedido pago**, com os mesmos itens, o mesmo cupom e o mesmo total. Depois dos 3 s, o carrinho esvazia;
  - o pedido duplicado não conta para o contador, então não encadeia um terceiro;
  - só vale para cartão aprovado. Pix e cartão recusado seguem a regra correta;
  - na duplicata, a biblioteca fica com **uma entrada** por jogo (a data é a do primeiro pedido), os pedidos ficam dois, e o `UMAVEZ` dá desconto nos dois;
  - pela API, reproduz com dois `POST` de chaves diferentes em menos de 3 s, na 2ª compra por cartão da sessão. Pela tela, com um clique duplo em "Pagar" na 2ª compra;
  - no `qa_user`, o botão desativado e a chave repetida impedem a duplicata, a API devolve o mesmo pedido e o carrinho esvazia na hora.
- **Como o `CHK_ACEITA_JOGO_COMPRADO` aparece na tela (escolha do construtor, vinda da revisão):** com login, o detalhe do jogo (`GET /api/games/{id}`) ganha o campo `na_biblioteca`, que a tela usa para mostrar "Na sua biblioteca". Com o bug, esse campo vem `false` para jogos comprados: o "Comprar" fica ativo, o jogo entra no carrinho e a compra conclui. A biblioteca continua com **uma entrada** por jogo, e os pedidos mostram as duas compras. O campo `na_biblioteca` é parte da documentação de produto (é o comportamento correto para o `qa_user`).
- **Os de frontend** (`CHK_VALIDADE_PASSADA`, `CHK_CONTADOR_DESATUALIZADO`, `CHK_CUPOM_LENTO`, `CHK_PAGAMENTO_DUPLICADO`, `CHK_ERROS_SEM_ANUNCIO`) ganham `presentationId` aleatórios. O lado da API de cada um consulta o mesmo código no servidor.
- O catálogo sorteável passa a ter **26 bugs** (4 de autenticação, 10 do catálogo e 12 de compra). As seeds documentadas das etapas anteriores mudam de sorteio. É esperado e fica escrito no guia de teste, e o gabarito ganha seeds novas onde for preciso.
- O pacote `checkout` só tem bugs desta área. O `checkout_bug_user` não ganha bugs de outras áreas.

## 8. Documentação

- `docs/produto/05-carrinho-e-compra.md`, **antes do código**: as regras da seção 5, mensagens, cupons, cartões mágicos e critérios de aceite. Descreve só o comportamento correto.
- `docs/produto/03-caixa-de-email.md`: os 2 e-mails novos.
- `docs/produto/90-guia-de-teste.md`:
  - o que o `checkout_bug_user` cobre;
  - estado inicial da biblioteca;
  - cartões mágicos;
  - relógio, promoções e Pix;
  - e-mail único por teste;
  - a observação sobre as seeds.
- **Swagger:** tags "Carrinho e Checkout" e "Biblioteca", com exemplos e todos os status; o `openapi.json` é atualizado.

## 9. Critério de pronto

- O `qa_user` e uma conta do cadastro funcionam 100% conforme a documentação.
- Cada um dos 12 bugs:
  - é reproduzível pelo `checkout_bug_user`;
  - tem teste interno ligado e desligado (inclusive com `BUGS_ENABLED=false`).
- O reset volta carrinho, pedidos, biblioteca, cupons e contadores ao estado inicial.
- O `check:bundle` está limpo, sem nenhum código ou sintoma dos novos bugs no site.
- O Swagger cobre as rotas novas, e o `openapi:check` passa.
- O `docker compose up` sobe do zero.
- No navegador, sem erros de JavaScript: comprar com cartão e com Pix, cupons, cartão recusado, preço que muda com o relógio, pedidos e biblioteca.

## 10. Deixado para o construtor

- Esquema das tabelas (carrinho, itens, pedidos, itens do pedido, uso de cupons, biblioteca).
- Quais 2 jogos formam a biblioteca inicial.
- Formato do código Pix fictício e do corpo dos e-mails.
- Componentes das máscaras e da lista de parcelas, acessíveis.
- Textos exatos, desde que escritos na documentação antes.
