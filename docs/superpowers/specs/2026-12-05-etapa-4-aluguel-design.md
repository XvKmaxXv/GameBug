# GameBug — Etapa 4: Aluguel
## Documento de design

> Complementa o design geral (`2026-11-28-site-jogos-qa-design.md`) e os das Etapas 1 a 3, que continuam valendo. Registra as decisões de 2026-12-05. Onde houver divergência, vale este.

---

## 1. Intenção e porquê

A Etapa 4 entrega o **aluguel**: alugar um jogo por 3, 7 ou 14 dias, escolhendo o dia de início num calendário, ver quando ele vence, renovar e perder o acesso quando o aluguel acaba.

É a área das **datas**. Ela existe para treinar o que mais quebra em sistemas reais e o que mais dá trabalho de automatizar: vencimento, virada de dia e de mês, fuso horário, contagem de dias, um campo de calendário e o uso do relógio de teste para "pular" dias sem esperar. O pacote do `rental_bug_user` (seção 7) cobre bugs de vários tipos, com peso maior nos de data.

O Matheus delegou todas as decisões, de produto e técnicas, ao construtor ("vai do seu jeito"). As regras abaixo são escolhas do construtor, aprovadas com este documento.

## 2. Objetivos, não objetivos e anti-objetivos

**Objetivos**
- Alugar pelo detalhe do jogo, com período (3, 7 ou 14 dias) e dia de início escolhido num calendário.
- O aluguel passa pelo mesmo carrinho e checkout da compra (cartão ou Pix), com troca de período e de data no carrinho.
- Aluguéis com status (agendado, ativo, expirado, encerrado), vencimento pelo relógio da sessão e bloqueio ao vencer.
- Renovação que soma dias a partir do fim do aluguel atual.
- Biblioteca com abas "Comprados" e "Alugados", e um "Jogar" simulado que respeita o acesso.
- Cruzamentos com a compra: comprar um jogo alugado, alugar um jogo comprado, cupom e promoção.
- Os 12 bugs da seção 7, cada um reproduzível e com teste interno ligado e desligado.
- Documentação oficial (`docs/produto/06-aluguel.md`) antes do código, mais o guia de teste, a doc de carrinho e compra e o Swagger atualizados.

**Não objetivos**
- Assinatura e o cruzamento com ela, como alugar um jogo do plano (Etapa 5).
- A biblioteca completa da Etapa 6 (aba "do plano", "Jogar" de verdade, filtros). Aqui o "Jogar" só confirma ou nega o acesso.
- Avisos em tempo real, como "Seu aluguel expira em 1 hora" (Etapa 7).
- Devolver um aluguel antes do fim ou pedir reembolso.
- As pendências das revisões das Etapas 0 a 3 (ficam para a etapa de polimento).

**Anti-objetivos**
- Um bug que aparece para o `qa_user`, para uma conta do cadastro ou com `BUGS_ENABLED=false`.
- Datas que variam com o fuso do navegador ou da máquina que roda a API. Toda data de aluguel segue o **horário de Brasília** e o relógio da sessão.
- Um aluguel que dá acesso depois de vencer, ou que nega acesso antes de vencer, para o `qa_user`.
- Pagar duas vezes pelo mesmo período (clique duplo, Pix e cartão do mesmo jogo).

## 3. Restrições

- Valem todas as regras do `CLAUDE.md` e das etapas anteriores (bugs só por `isActive` e `presentationId`, Problem Details com 422 na validação, Swagger com `openapi:check`, `check:bundle`, commits sem atribuição).
- Aluguel, carrinho, checkout, pedidos e biblioteca exigem login (401 sem sessão). "Alugar" sem login leva a `/login?volta=...`.
- Tudo é da caixa de areia da sessão. O reset devolve aluguéis, carrinho, pedidos e biblioteca ao estado inicial.
- **Toda data usa o relógio do produto da sessão, em horário de Brasília (UTC−3 fixo, sem horário de verão)**: início, vencimento, dias restantes, "hoje" do calendário.
- Dinheiro em centavos inteiros; a API devolve reais com 2 casas, como nas Etapas 2 e 3.

## 4. Abordagens consideradas (escolhas do construtor)

- **Aluguel como um tipo de item do carrinho e do pedido (escolhida).** O item do carrinho ganha `tipo` (`compra` ou `aluguel`), e o de aluguel leva `dias` e `inicio`. O checkout, o Pix, a idempotência, os e-mails e os pedidos da Etapa 3 servem aos dois tipos. O pedido pago cria os aluguéis.
  - Reaproveita o que já foi testado e dá os cruzamentos de graça (carrinho misto, cupom, Pix com aluguel).
  - *Descartada:* um botão "Alugar agora" que cobra direto, fora do carrinho. Duplicaria o checkout e tiraria do aluguel os casos de carrinho misto.
  - *Descartada:* aluguel sem pagamento (só "pegar emprestado"). Fugiria do design geral, que define preço por período.
- **Período por dias de calendário em Brasília (escolhida).** Um aluguel de N dias cobre N dias de calendário, do dia de início ao dia início + N − 1, e vence à meia-noite que encerra o último dia. É a regra que uma pessoa entende ("alugou dia 5 por 3 dias, vale dias 5, 6 e 7") e a que mais rende bugs de data (um dia a menos, fuso, virada de mês).
  - *Descartada:* N × 24 horas a partir do pagamento. Mais simples, mas o calendário perderia sentido e os vencimentos cairiam em horas quebradas.
- **Status do aluguel calculado na leitura, pelo relógio (escolhida).** Como o Pix da Etapa 3: avançar o relógio muda o status sem tarefa agendada, de forma reproduzível.

## 5. O produto (regras corretas)

### 5.1 Período, início e vencimento

- **Períodos:** 3, 7 ou 14 dias, com os preços de aluguel do catálogo (`aluguel.dias_3`, `dias_7`, `dias_14`).
- **Dia de início:** de **hoje** até **hoje + 30 dias**, em horário de Brasília. "Hoje" é o dia do relógio da sessão.
- **Cobertura:** um aluguel de N dias com início no dia D vale de D até D + N − 1, inclusive. Ele **vence às 00:00 do dia D + N** (horário de Brasília).
  - Exemplo: início 05/12, 3 dias → vale 05, 06 e 07/12 e vence às 00:00 de 08/12.
  - Virada de mês e de ano seguem o calendário: início 30/12, 3 dias → vence às 00:00 de 02/01.
- **Quando começa:** com início hoje, o acesso começa **na hora do pagamento** (cartão aprovado ou Pix confirmado). Com início futuro, começa às 00:00 do dia D.
- **Pix que atravessa a meia-noite:** se o Pix for confirmado depois que o dia de início já começou, o acesso começa na confirmação, e o vencimento continua o mesmo (o período é de dias de calendário).

### 5.2 Status do aluguel

| Status | Quando | Acesso ("Jogar") |
| --- | --- | --- |
| `agendado` | Pago, antes das 00:00 do dia de início | Não: "Seu aluguel começa em DD/MM/AAAA." |
| `ativo` | Entre o início e o vencimento | Sim |
| `expirado` | Depois do vencimento | Não: "Seu aluguel expirou." |
| `encerrado` | O jogo foi comprado durante o aluguel (seção 5.6) | Pelo jogo comprado |

- O status é **calculado a cada leitura**, pelo relógio da sessão. Avançar o relógio passa um aluguel de `agendado` a `ativo` e de `ativo` a `expirado`.
- **Dias restantes** (`dias_restantes`), só no `ativo`: quantos dias de calendário faltam, contando hoje. No último dia vale 1. Nos outros status vale 0.

### 5.3 Alugar pelo detalhe do jogo

- O botão **"Alugar"** passa a funcionar. Ele abre um painel na própria página com:
  - **Período**, em radio: "3 dias — R$ X", "7 dias — R$ Y", "14 dias — R$ Z". Nada vem marcado; escolher é obrigatório.
  - **Início**, um campo de data `DD/MM/AAAA` com um botão que abre um **calendário**. O campo vem com hoje. Dá para digitar ou escolher no calendário.
    - No calendário, os dias antes de hoje e depois de hoje + 30 ficam desativados. Dá para trocar de mês com "Mês anterior" e "Próximo mês".
    - O calendário funciona por teclado (setas mudam o dia, Enter escolhe, Esc fecha) e é anunciado ao leitor de tela.
  - O texto **"Vence em DD/MM/AAAA às 00:00"**, atualizado ao escolher período e início.
  - **"Adicionar ao carrinho"**.
- **Erros do painel** (ao lado do campo, anunciados): período não escolhido → "Escolha o período."; data inválida → "Data inválida."; data antes de hoje → "A data de início não pode ser no passado."; depois de hoje + 30 → "Escolha um início em até 30 dias.".
- **Estados do botão "Alugar":**
  - jogo comprado → "Alugar" desativado (o "Comprar" já mostra "Na sua biblioteca");
  - aluguel `ativo` ou `agendado` → o painel abre em modo renovação (seção 5.5), com o texto "Alugado até DD/MM/AAAA";
  - jogo no carrinho como aluguel → "No carrinho";
  - jogo no carrinho como compra → "Alugar" desativado, com a dica "Este jogo está no carrinho para compra.".

### 5.4 Carrinho e checkout com aluguel

- **Um jogo entra no carrinho uma vez só**, como compra **ou** como aluguel. A segunda vez → **409** "Este jogo já está no carrinho.".
- Aluguel de jogo comprado → **409** "Você já tem este jogo.".
- Aluguel novo de jogo com aluguel `ativo` ou `agendado` → **409** "Você já aluga este jogo. Use a renovação.". A renovação tem rota própria (seção 5.5).
- Jogo num Pix aguardando → **409** "Este jogo está num pedido aguardando pagamento." (regra da Etapa 3, vale para os dois tipos).
- O limite de **10 itens** conta compras e aluguéis.
- **Item de aluguel no carrinho:** mostra "Aluguel", o período e "de DD/MM/AAAA a DD/MM/AAAA" (o último dia coberto). Dá para **trocar o período** (lista suspensa) e **o início** (o mesmo campo de data com calendário). O total atualiza na hora.
- **Preço do aluguel:** o do período, **sem promoção** (as promoções do catálogo valem só para compra).
- **Cupom não vale para aluguel.** A base do cupom continua sendo os itens de **compra** sem promoção. Carrinho só de aluguéis + cupom → **422** "Este cupom não vale para aluguéis.". Carrinho com aluguel e compra em promoção, sem compra fora de promoção → a mensagem da Etapa 3 ("Este cupom não vale para jogos em promoção.").
- **Checkout:**
  - o resumo mostra os aluguéis com período e datas;
  - **início que já passou** (o relógio avançou desde que o item entrou) → **409** "A data de início de um aluguel já passou. Escolha outra." com o carrinho atual; nenhum pedido é criado;
  - o resto (formulário, cartões mágicos, Pix, idempotência, preço mudou) segue a Etapa 3.
- **Pedido pago** com aluguel cria o aluguel. O pedido mostra o item como "Aluguel — 7 dias, de 05/12/2026 a 11/12/2026".
- **Pix aguardando** com aluguel: o aluguel só existe depois da confirmação. Pix expirado não cria aluguel.

### 5.5 Renovação

- Só para aluguel `ativo` ou `agendado`. Pela biblioteca (botão "Renovar") ou pelo detalhe do jogo.
- A renovação escolhe só o **período** (3, 7 ou 14 dias), sem calendário: os dias somam **a partir do vencimento atual**. Exemplo: vence 08/12, renova 7 dias → passa a vencer às 00:00 de 15/12.
- Entra no carrinho como item de aluguel do tipo renovação ("Renovação — 7 dias, até 14/12/2026"), com o preço do período, e é paga no checkout como qualquer item.
- **Limite:** depois da renovação, o **último dia coberto** não pode passar de **hoje + 60 dias** (ou seja, `vence_em` no máximo às 00:00 de hoje + 61) → **409** "A renovação passaria do limite de 60 dias.". Conferido ao renovar, ao trocar o período no carrinho e no checkout.
- Aluguel `expirado` não renova → **409** "Este aluguel expirou. Alugue de novo.". Na tela, o botão vira "Alugar de novo", que abre o painel normal (com calendário).
- Se o aluguel vencer com a renovação ainda no carrinho, o checkout responde **409** "Este aluguel expirou. Alugue de novo." e não cria pedido.
- Pago, a renovação estende o mesmo aluguel. O histórico do aluguel mostra o pedido de origem e o de cada renovação.

### 5.6 Cruzamentos com a compra

- **Comprar um jogo alugado:** pode, pelo preço normal de compra (sem desconto). No pagamento, o aluguel fica `encerrado` e o jogo entra na biblioteca como comprado.
  - Um aluguel `agendado` também é encerrado. Não há reembolso (documentado).
- **Alugar um jogo comprado:** recusado (seção 5.4).
- **Carrinho misto:** compras e aluguéis no mesmo pedido, com um pagamento só.

### 5.7 Biblioteca (`/biblioteca`) e "Jogar"

- Duas abas: **"Comprados"** (a lista da Etapa 3) e **"Alugados"**.
- **Alugados:** capa, nome, status e a data que importa:
  - `agendado`: "Começa em DD/MM/AAAA";
  - `ativo`: "Vence em DD/MM/AAAA às 00:00" e "Faltam N dias" ("Último dia" quando N = 1);
  - `expirado`: "Expirou em DD/MM/AAAA";
  - `encerrado`: "Comprado em DD/MM/AAAA".
  - Ordem: ativos (vencimento mais próximo primeiro), agendados, expirados, encerrados.
  - Botões: "Jogar", "Renovar" (ativo e agendado), "Alugar de novo" (expirado).
- **"Jogar"** (também nos comprados): pede acesso à API. Com acesso, mostra um aviso "Iniciando <nome do jogo>..." (simulado). Sem acesso, mostra a mensagem da seção 5.2 e o botão fica desativado na lista.
- Aba vazia: "Você ainda não alugou jogos" e link para `/jogos`.

### 5.8 Estado inicial

- Os usuários pré-cadastrados ganham, além dos 2 jogos comprados da Etapa 3, **2 aluguéis**, vindos de **um pedido pago `GB-0003`**, feito 5 dias antes do início da sessão:
  - um de **3 dias**, já **expirado** (venceu há 2 dias);
  - um de **7 dias**, **ativo**, vencendo em 2 dias.
- Os 2 jogos são escolhidos pelo construtor: sem promoção e fora dos jogos usados por bugs visuais do catálogo (como foi feito na Etapa 3).
- O próximo pedido da sessão passa a ser **`GB-0004`**. A doc de carrinho e compra e o guia de teste são atualizados (hoje dizem GB-0003). Contas do cadastro continuam começando vazias, em GB-0001.
- O reset volta a esse estado, com as datas recalculadas a partir do relógio da sessão.

### 5.9 E-mails

- **"Pedido GB-XXXX confirmado"** passa a listar os aluguéis com período e datas.
- Não há e-mail de aviso de vencimento nesta etapa (Etapa 7).

### 5.10 API

Tag nova **"Aluguel"**; "Carrinho e Checkout" e "Biblioteca" ganham campos.

| Rota | O que faz |
| --- | --- |
| `POST /api/cart/items` | Passa a aceitar `{ jogo_id, tipo: "aluguel", dias, inicio }` (`inicio` em `AAAA-MM-DD`). Sem `tipo`, é compra, como antes |
| `PATCH /api/cart/items/{jogo_id}` | Troca `dias` e/ou `inicio` de um aluguel → **200** com o carrinho. Item de compra → **409** "Só aluguéis têm período.". Numa renovação, só `dias`: mandar `inicio` → **409** "A renovação não tem data de início." |
| `GET /api/rentals` | Aluguéis da sessão, com status, `inicio`, `vence_em`, `dias_restantes` e histórico de pedidos |
| `GET /api/rentals/{id}` | Detalhe. De outra sessão → **404** |
| `POST /api/rentals/{id}/renew` | `{ dias }` → **201** com o carrinho (a renovação entra nele) |
| `POST /api/library/{jogo_id}/play` | **200** `{ jogo, iniciado_em }` com acesso; **403** com a mensagem da seção 5.2 sem acesso; **404** se o jogo não está na biblioteca nem alugado |
| `GET /api/library` | Passa a separar `comprados` e `alugados` |
| `GET /api/games/{id}` | Com login, ganha `aluguel_atual` (`null` ou `{ id, status, vence_em }`), ao lado do `na_biblioteca` |

- Validação → **422**: `dias` fora de 3/7/14, `inicio` com formato inválido, `inicio` fora de hoje..hoje + 30.
- **Mudança na resposta do `GET /api/library`:** passa de uma lista a um objeto com duas listas. Isso quebra quem usa a forma antiga. Fica registrado no guia de teste e no changelog da etapa (o site ainda não tem usuários externos).

### 5.11 Casos de borda (decisões do construtor, vindas da revisão do documento)

- **Um aluguel por contratação.** Alugar de novo um jogo cujo aluguel expirou cria um aluguel novo; o expirado continua na aba "Alugados". Renovar estende o mesmo aluguel. Por jogo, há no máximo **um** aluguel `ativo` ou `agendado` ao mesmo tempo (a regra da seção 5.4 garante).
  - `aluguel_atual` do detalhe do jogo é esse aluguel `ativo` ou `agendado`, ou `null`.
  - "Jogar" por `jogo_id`: tem acesso se o jogo foi comprado ou se há aluguel `ativo`. Sem acesso, a mensagem vem do aluguel `agendado`, se houver; senão, do expirado mais recente.
- **Renovação paga por Pix:** se o aluguel vencer antes de o Pix ser confirmado, "Simular pagamento" responde **409** "Este aluguel expirou. Alugue de novo." e o Pix continua aguardando até vencer (mesma linha do cupom `UMAVEZ` na Etapa 3). O limite de 60 dias não é conferido de novo na confirmação: com o tempo passando, ele só fica mais folgado.
- **Dias restantes** contam dias de calendário de Brasília, sem horas: um aluguel pago às 15:00 do dia de início tem os mesmos dias restantes que um que começou às 00:00.
- **Pedido `GB-0003` inicial:** aparece em `/pedidos` com a data do passado, como `GB-0001` e `GB-0002`. Não gera e-mail (os pedidos iniciais da Etapa 3 também não geram).
- **Bugs da Etapa 3 com aluguéis no carrinho:**
  - valem para o carrinho e o pedido inteiros, com aluguéis ou não: `CHK_CONTADOR_DESATUALIZADO` (conta todos os itens), `CHK_CUPOM_LENTO`, `CHK_CUPOM_CAIXA_ESPACO`, `CHK_UMAVEZ_REUTILIZAVEL`, `CHK_VALIDADE_PASSADA`, `CHK_ERROS_SEM_ANUNCIO`, `CHK_STATUS_201_VIRA_200`, `CHK_PEDIDO_SEM_DESCONTO`;
  - só mexem na base do cupom das **compras**: `CHK_CUPOM_ACUMULA_PROMO` (põe as compras em promoção, não os aluguéis) e `CHK_TOTAL_CENTAVO` (o cálculo item a item só passa pelas compras). Aluguel na base do cupom é só o `RNT_CUPOM_NO_ALUGUEL`;
  - `CHK_ACEITA_JOGO_COMPRADO` vale só para **compra**: alugar um jogo comprado continua recusado;
  - `CHK_PAGAMENTO_DUPLICADO` duplica o pedido inteiro, com os aluguéis. Na duplicata, cada aluguel existe **uma vez** (sem dias a mais), como a biblioteca tem uma entrada por jogo; os pedidos ficam dois.

## 6. Localizadores (registro interno)

| Tela | Classificação |
| --- | --- |
| Painel "Alugar" do detalhe e o calendário | sem `data-testid` (só rótulos e papéis acessíveis: é o treino de calendário "difícil") |
| Itens de aluguel no `/carrinho` | com `data-testid`, como o resto do carrinho |
| `/biblioteca` (as duas abas) | sem `data-testid` |
| Detalhe do pedido | com `data-testid` (o item de aluguel ganha `pedido-item-<slug>-periodo`) |

## 7. Bugs da área

Todos de escopo `sessao`, no **pacote `rental`** (os 12, para o `rental_bug_user`) e no sorteio do `chaos_user`.

| Código interno | Tipo | O que acontece |
| --- | --- | --- |
| `RNT_VENCE_DIA_ANTES` | data (API) | O vencimento é calculado com N − 1 dias: um aluguel de 3 dias vence um dia antes. A tela mostra a data errada e o acesso acaba antes |
| `RNT_VIRADA_UTC` | data (API) | O vencimento usa a meia-noite UTC: o aluguel acaba às **21:00** do último dia (horário de Brasília), e `vence_em` sai 3 h adiantado |
| `RNT_RENOVA_DE_HOJE` | funcional (API) | A renovação soma os dias a partir de hoje, não do vencimento: renovar perde os dias que faltavam |
| `RNT_EXPIRADO_JOGA` | funcional (API) | `POST /api/library/{jogo_id}/play` de um aluguel expirado responde 200. A lista mostra "Expirado", mas o "Jogar" funciona |
| `RNT_INICIO_PASSADO` | validação (API e frontend) | O calendário deixa escolher dias antes de hoje, e a API aceita `inicio` no passado: o aluguel começa "ontem" e vence antes do esperado |
| `RNT_PRECO_PERIODO` | cálculo (API) | O aluguel de 14 dias é cobrado pelo preço de 7. A tela do detalhe mostra o preço certo; carrinho, checkout e pedido, o errado |
| `RNT_CUPOM_NO_ALUGUEL` | cálculo (API) | A base do cupom inclui os aluguéis: o desconto sai maior, e o cupom é aceito num carrinho só de aluguéis |
| `RNT_DATA_FORMATO_US` | visual (frontend) | Na aba "Alugados", as datas aparecem como MM/DD/AAAA ("Vence em 12/08/2026" para 8 de dezembro). Só aparece com dia ≤ 12 |
| `RNT_TOTAL_NAO_ATUALIZA` | funcional (frontend) | Trocar o período de um aluguel no carrinho muda o item, mas o total não atualiza até recarregar a página. O checkout cobra o valor certo (o servidor recalcula), então o "preço mudou" (409) aparece |
| `RNT_CALENDARIO_SEM_TECLADO` | acessibilidade (frontend) | O calendário não responde às setas nem ao Esc, os dias não têm nome acessível (só o número) e os desativados não são anunciados como indisponíveis |
| `RNT_LISTA_LENTA` | desempenho (API e frontend) | `GET /api/rentals` e a aba "Alugados" demoram 6 s, e a aba não mostra carregamento: aparece "Você ainda não alugou jogos" até chegar a resposta |
| `RNT_DIAS_RESTANTES_NEGATIVO` | api | `GET /api/rentals` devolve `dias_restantes` negativo para aluguéis expirados (−2 para um que venceu há 2 dias), em vez de 0. A tela continua certa |

- Os de frontend (`RNT_INICIO_PASSADO`, `RNT_DATA_FORMATO_US`, `RNT_TOTAL_NAO_ATUALIZA`, `RNT_CALENDARIO_SEM_TECLADO`, `RNT_LISTA_LENTA`) ganham `presentationId` aleatórios. O lado da API de cada um consulta o mesmo código no servidor.
- O catálogo sorteável passa a ter **38 bugs** (26 + 12). As seeds documentadas mudam de sorteio de novo; o guia de teste avisa e o gabarito ganha seeds novas onde for preciso.
- O pacote `rental` só tem bugs desta área.
- O estado inicial (seção 5.8) dá ao `rental_bug_user` um aluguel ativo e um expirado já no login, para os bugs de vencimento e de "Jogar" aparecerem sem preparar nada.
- O gabarito (`apps/api/src/bugs/README.md`) documenta, para cada bug, como reproduzir pelo relógio (ex.: `RNT_VIRADA_UTC`: avançar até as 21:30 do último dia).

## 8. Documentação

- `docs/produto/06-aluguel.md`, **antes do código**: as regras da seção 5, mensagens e critérios de aceite. Só o comportamento correto.
- `docs/produto/05-carrinho-e-compra.md`: itens de aluguel no carrinho, cupom × aluguel, próximo pedido GB-0004, a nova forma do `GET /api/library`.
- `docs/produto/03-caixa-de-email.md`: o e-mail de pedido com aluguéis.
- `docs/produto/90-guia-de-teste.md`: o que o `rental_bug_user` cobre, o estado inicial com aluguéis, como usar o relógio para vencer e para virar o dia, a observação sobre as seeds.
- Swagger: tag "Aluguel" e os campos novos, com exemplos e todos os status; `openapi.json` atualizado.

## 9. Critério de pronto

- O `qa_user` e uma conta do cadastro funcionam 100% conforme a documentação.
- Cada um dos 12 bugs é reproduzível pelo `rental_bug_user` e tem teste interno ligado e desligado (inclusive com `BUGS_ENABLED=false`).
- Os bugs da Etapa 3 continuam iguais para o `checkout_bug_user` (inclusive com aluguéis no carrinho, onde se aplicar).
- O reset volta aluguéis, carrinho, pedidos e biblioteca ao estado inicial.
- `check:bundle` limpo, Swagger completo, `openapi:check` passa, `docker compose up` sobe do zero, smoke OK.
- No navegador, sem erros de JavaScript: alugar com início hoje e futuro, calendário por mouse e teclado, carrinho misto, trocar período e início, Pix com aluguel, avançar o relógio para agendado → ativo → expirado, renovar, comprar um jogo alugado, "Jogar" com e sem acesso, reset.

## 10. Deixado para o construtor

- Esquema das tabelas (aluguel, renovações, colunas novas do carrinho e do item do pedido).
- Os 2 jogos dos aluguéis iniciais.
- O componente do calendário (acessível, com o padrão de grade de datas da WAI-ARIA).
- Textos exatos, desde que escritos na documentação antes.
- Como o `GET /api/rentals` mostra o histórico de pedidos de cada aluguel.
