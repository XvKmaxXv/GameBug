# Área do usuário

Esta página define a área do usuário: a biblioteca com busca e ordenação, a tela do jogo com o minijogo, o perfil (dados, preferências, foto e histórico), o cartão do jogador, a lista de desejos e o comportamento no celular. Tudo exige login: sem sessão, a API responde **401** e as telas levam a `/login?volta=<tela>`.

Tudo é da caixa de areia da sessão. O reset (`POST /api/test/reset`) apaga o perfil editado, a foto e a lista de desejos, e volta preferências e nome ao estado inicial.

## Biblioteca (`/biblioteca`)

- As três abas (Comprados, Alugados, Do plano) seguem como em [Carrinho e compra](05-carrinho-e-compra), [Aluguel](06-aluguel) e [Assinatura](07-assinatura).
- **Busca** por nome, sem diferenciar maiúsculas e acentos, num campo acima das abas. Vale para a aba aberta. Sem resultado: "Nenhum jogo encontrado para "<termo>"."
- **Ordenação** num combobox: "Nome (A–Z)" (padrão), "Nome (Z–A)" e "Adicionados recentemente".
  - "Adicionados recentemente" usa a data em que o jogo entrou na biblioteca. Nos alugados, o início do aluguel. Na aba "Do plano", que não tem data, usa a ordem por nome.
- Busca, ordenação e aba ficam na URL (`?busca=&ordem=&aba=`): dá para abrir direto.
- A API da biblioteca não muda: busca e ordenação são da tela.
- **"Jogar"** (na biblioteca e no detalhe do jogo) só leva a `/jogar/{slug}`. Quem chama `POST /api/library/{id}/play` é a tela do jogo. O "Jogar" desativado continua desativado nos mesmos casos de antes.

## Tela do jogo (`/jogar/{slug}`)

- Ao abrir, a tela busca o jogo por `GET /api/games/{slug}` e chama `POST /api/library/{id}/play`. Com 200, mostra:
  - o nome do jogo e "Jogando agora";
  - o tempo de jogo (mm:ss, contado desde a abertura);
  - um `<iframe title="Jogo: <nome>">` com o minijogo;
  - "Pontuação: N", com a pontuação recebida do iframe;
  - o botão "Sair do jogo", que volta à biblioteca.
- Com 403 ou 404 do `play` (sem acesso, aluguel vencido, assinatura pendente...), mostra a mensagem da API e o link "Voltar à biblioteca", sem iframe. Slug inexistente: página de não encontrado.
- **Minijogo** (dentro do iframe, `/player/index.html?jogo=<slug>`): capa do jogo, nome, "Pontos: 0" e o botão "Clique para pontuar".
  - Cada clique soma **1 ponto** e manda `{ "tipo": "pontuacao", "pontos": N }` à tela por `postMessage`.
  - "Pausar" / "Continuar" para e retoma a aceitação de cliques.
  - Aos **10 pontos**, mostra "Você venceu!".
- A tela só aceita mensagens da mesma origem. A pontuação não é salva no servidor.

## Perfil (`/perfil`)

### Dados

| Campo            | Regra                                                                                                                                                                                  |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nome de exibição | Obrigatório, de **2 a 40** caracteres depois de tirar os espaços das pontas. Começa igual ao nome de usuário (usuário de teste) ou aos **40 primeiros** caracteres do nome do cadastro |
| Bio              | Opcional, até **160** caracteres, com contador "N/160", sem os espaços das pontas                                                                                                      |
| Usuário / e-mail | Só leitura. Usuário de teste mostra o nome de usuário; conta do cadastro mostra o e-mail                                                                                               |

- Botão "Salvar". Sucesso: aviso "Perfil atualizado." Erro: mensagem no campo.

### Preferências

Três toggles que **salvam na hora**, sem botão. Cada um mostra o estado salvo; se a gravação falhar, volta ao estado anterior e mostra o erro.

| Preferência                    | Chave           | Padrão    | Efeito                                                                                                                                                                                                                           |
| ------------------------------ | --------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Receber ofertas por e-mail     | `ofertas_email` | desligada | Ligada, em conta do cadastro: o aviso de promoção da lista de desejos também chega por e-mail (veja [Notificações e incidentes](09-notificacoes-e-incidentes))                                                                   |
| Avisos de aluguel e assinatura | `avisos`        | ligada    | Desligada: não saem os avisos de aluguel (vencendo e vencido), do teste grátis e das cobranças da assinatura, no sino e no e-mail. Os outros avisos saem sempre (veja [Notificações e incidentes](09-notificacoes-e-incidentes)) |
| Esconder jogos 18+             | `esconder_18`   | desligada | Ligada: a listagem e a busca (`GET /api/games`) e a home (`GET /api/home`) não mostram jogos com classificação "18". O detalhe continua abrindo pelo link; biblioteca e lista de desejos não mudam                               |

A quarta preferência, `perfil_publico` (padrão desligada), é a do cartão do jogador, abaixo. Só guarda.

### Foto de perfil

- "Enviar foto" abre o seletor de arquivo (`accept="image/png,image/jpeg,image/webp"`, com rótulo).
- Aceita **PNG, JPEG ou WebP**, reconhecidos pela **assinatura do conteúdo** (não pela extensão nem pelo tipo informado), de até **1 MB** (1.048.576 bytes). O tamanho é conferido antes do tipo.
- **Teto do envio: 10 MB** (10.485.760 bytes). Acima disso, a API responde **413**. O nginx do Docker aceita corpos de até 11 MB, para o 413 vir da API; acima disso, ele mesmo responde o 413 com a mesma mensagem, em Problem Details.
- Durante o envio, a tela mostra uma prévia e "Enviando...". Sucesso: a foto aparece no perfil e no menu do usuário.
- "Remover foto" volta às iniciais do nome de exibição.

### Histórico (tabela "Histórico da conta")

- Linhas:
  - **Pedido** (número `GB-XXXX`, valor total, status do pedido como em `/pedidos`). Descrição: os nomes dos jogos na ordem do pedido, separados por ", ", até 3; com mais, "e mais N". Pedidos de compra, de aluguel e mistos entram igual.
  - **Assinatura** (número `AS-XXXX`, valor, "Aprovada" ou "Recusada"). Descrição: "Assinatura", "Renovação", "Upgrade" ou "Pagamento da pendência", seguido de " — plano Básico" ou " — plano Premium".
  - **Lista de desejos** (sem número, valor nem status; descrição "Adicionou <jogo>"). Cada adição fica registrada mesmo que o jogo saia da lista depois (remover ou comprar não apaga a linha). O reset apaga os registros.
- Colunas: Data, Tipo, Número, Descrição, Valor, Status.
- **Ordenação** clicando no cabeçalho de Data ou Valor, que alterna crescente e decrescente (com `aria-sort`). Padrão: Data decrescente. Ordenar por valor deixa as linhas sem valor por último, **nos dois sentidos**. Empate: data decrescente.
- **Paginação:** **10** linhas por página, com "Anterior", "Próxima" e "Página N de M". Sem linhas: "Nada por aqui ainda."
- A tela pede cada página à API.

## Cartão do jogador

- No topo do perfil, o elemento `<gb-cartao-jogador>` usa **Shadow DOM aberto** e mostra a foto (ou as iniciais), o nome de exibição, "Membro desde DD/MM/AAAA" (início da sessão) e três números:
  - jogos na biblioteca: jogos diferentes com acesso agora (comprados, aluguéis ativos e do plano com acesso, sem repetir);
  - jogos na lista de desejos;
  - pedidos: todos os da sessão, em qualquer status.
- Dentro da sombra há o toggle "Perfil público" (padrão desligado, `role="switch"`, com rótulo). Mudá-lo grava `perfil_publico` pela mesma rota das preferências e mostra "Salvo" no cartão. O perfil público não é visível a outras pessoas.

## Lista de desejos (`/lista-de-desejos`)

- **Adicionar:** no detalhe do jogo, "Adicionar à lista de desejos". Já na lista: "Na sua lista de desejos" (clicar remove). Sem login: leva ao login.
- **Não entra:** jogo já comprado, jogo já na lista, lista com 30 jogos e jogo inexistente (mensagens na tabela abaixo). Alugados e do plano podem entrar.
- **Cada item:** posição, capa, nome, preço atual (em promoção, o preço da promoção e o antigo riscado), selo "Em promoção", data em que entrou, "Adicionar ao carrinho" (compra) e "Remover".
- **Limite:** 30 jogos. Item novo entra no **fim**.
- **Reordenar:** arrastando pela alça "Arrastar <nome>" (mouse e toque) ou pelo teclado (foco na alça, espaço para pegar, setas para mover, espaço para soltar, Esc cancela). A ordem salva na hora e sobrevive ao recarregar. Se a gravação falhar, a lista volta à ordem anterior e mostra o erro.
- **Comprar remove:** quando um pedido com o jogo como **compra** é pago (cartão ou Pix confirmado), o jogo sai da lista. Aluguel não remove. Cartão recusado e Pix aguardando ou expirado também não.
- Lista vazia: "Sua lista de desejos está vazia." com link para `/jogos`.
- **Menu da conta** (botão de avatar no cabeçalho): mostra o nome de exibição e o usuário, e traz Perfil, Pedidos, Lista de desejos, Minha sessão e Sair. O avatar mostra a foto (ou as iniciais). No celular, o menu lateral lista esses itens diretamente, junto com Início, Jogos, Biblioteca, Assinatura e Documentação.

## Responsividade

- **Biblioteca:** no celular, busca e ordenação ficam uma sobre a outra e as abas rolam na horizontal.
- **Histórico:** abaixo de **640 px**, cada linha vira um cartão com os mesmos dados; a ordenação passa a um combobox "Ordenar por", com a mesma paginação. A página não ganha rolagem horizontal.
- **Lista de desejos:** um item por linha, com a alça à esquerda (arrasta por toque).
- **Tela do jogo:** o iframe ocupa a largura toda, em proporção 16:9.
- O filtro lateral do catálogo no celular não muda (veja [Catálogo](04-catalogo)).

## Estado inicial

- Nome de exibição: o nome de usuário (teste) ou o do cadastro (até 40 caracteres). Bio vazia. Sem foto.
- Preferências: `ofertas_email` desligada, `avisos` ligada, `esconder_18` desligada, `perfil_publico` desligada.
- Lista de desejos vazia.
- Histórico: usuários de teste começam com **3 linhas** (os pedidos `GB-0001`, `GB-0002` e `GB-0003`); contas do cadastro, com 0. Com 8 adições à lista de desejos, o usuário de teste chega à página 2.
- O reset volta tudo isso.

## API

Tags "Perfil" e "Lista de desejos" no Swagger. Toda rota daqui exige login (401 sem ele) e pode responder 429 (limite de requisições). A coluna "Erros" lista os outros status de cada rota; as mensagens estão na tabela seguinte.

| Rota                              | O que faz                                                                                                                                                                                                                                                                   | Erros                              |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `GET /api/profile`                | `{ usuario, email, nome_exibicao, bio, tem_avatar, membro_desde, preferencias: { ofertas_email, avisos, esconder_18, perfil_publico }, contagem: { biblioteca, lista_desejos, pedidos } }`. `usuario` é o nome de usuário (teste) ou `null`; `email` é o da conta ou `null` | —                                  |
| `PATCH /api/profile`              | `{ nome_exibicao?, bio?, preferencias?: { ...parcial } }` → 200 com o perfil                                                                                                                                                                                                | 422                                |
| `POST /api/profile/avatar`        | `multipart/form-data`, campo `arquivo` → 200 com o perfil                                                                                                                                                                                                                   | 413, 422                           |
| `GET /api/profile/avatar`         | A imagem, com o `Content-Type` certo e `Cache-Control: no-store`                                                                                                                                                                                                            | 404 (sem foto)                     |
| `DELETE /api/profile/avatar`      | 204 (também sem foto)                                                                                                                                                                                                                                                       | —                                  |
| `GET /api/profile/history`        | `?pagina=1&ordem=data\|valor&direcao=desc\|asc` → `{ itens, pagina, por_pagina: 10, total, total_paginas }`                                                                                                                                                                 | 422 (`pagina`, `ordem`, `direcao`) |
| `GET /api/wishlist`               | Itens em ordem: `{ jogo_id, slug, nome, posicao, preco, preco_original, em_promocao, adicionado_em }` (sem capa: ela é desenhada pelo `slug`)                                                                                                                               | —                                  |
| `POST /api/wishlist`              | `{ jogo_id }` → 201 com o item                                                                                                                                                                                                                                              | 404, 409, 422                      |
| `DELETE /api/wishlist/{jogo_id}`  | 204                                                                                                                                                                                                                                                                         | 404, 422 (id inválido)             |
| `PUT /api/wishlist/order`         | `{ jogo_ids: [...] }` com exatamente os jogos da lista → 200 com a lista                                                                                                                                                                                                    | 422                                |
| `GET /api/games`, `GET /api/home` | Respeitam `esconder_18` (com login)                                                                                                                                                                                                                                         | —                                  |
| `GET /api/games/{id}`             | Ganha `na_lista_desejos`                                                                                                                                                                                                                                                    | —                                  |
| `GET /api/auth/me`                | `usuario` ganha `nome_exibicao` e `tem_avatar`                                                                                                                                                                                                                              | —                                  |

- Item do histórico: `{ data, tipo, numero, descricao, valor, status }`, com `tipo` `pedido`, `assinatura` ou `lista_desejos`. `numero`, `valor` e `status` são `null` quando não se aplicam. Os status vêm como códigos: `pago`, `aguardando_pagamento`, `recusado`, `expirado` (pedidos) e `aprovada`, `recusada` (assinatura); a tela os traduz.
- `pagina` acima da última → 200 com `itens: []`. `pagina` menor que 1 ou não inteira → 422.

### Mensagens e status de erro

| Situação                                                 | Status | Campo                  | Mensagem                                                            |
| -------------------------------------------------------- | ------ | ---------------------- | ------------------------------------------------------------------- |
| Nome de exibição fora de 2–40                            | 422    | `nome_exibicao`        | "O nome de exibição precisa ter de 2 a 40 caracteres."              |
| Bio acima de 160                                         | 422    | `bio`                  | "A bio pode ter no máximo 160 caracteres."                          |
| Preferência não booleana                                 | 422    | `preferencias.<chave>` | "A preferência precisa ser true ou false."                          |
| `preferencias` que não é objeto                          | 422    | `preferencias`         | "As preferências precisam ser um objeto com valores true ou false." |
| Sem arquivo                                              | 422    | `arquivo`              | "Escolha uma imagem."                                               |
| Arquivo acima de 1 MB                                    | 422    | `arquivo`              | "A imagem deve ter no máximo 1 MB."                                 |
| Arquivo que não é PNG/JPEG/WebP                          | 422    | `arquivo`              | "Envie uma imagem PNG, JPEG ou WebP."                               |
| Corpo acima de 10 MB                                     | 413    | —                      | "O arquivo passa do limite de envio (10 MB)."                       |
| `GET /api/profile/avatar` sem foto                       | 404    | —                      | "Você não tem foto de perfil."                                      | 404 (sem foto) |
| Jogo já comprado, ao adicionar à lista                   | 409    | —                      | "Você já tem este jogo."                                            |
| Jogo já na lista                                         | 409    | —                      | "Este jogo já está na sua lista de desejos."                        |
| Lista cheia                                              | 409    | —                      | "Sua lista de desejos está cheia (30 jogos)."                       |
| Jogo inexistente                                         | 404    | —                      | "Jogo não encontrado."                                              |
| `DELETE` de jogo fora da lista                           | 404    | —                      | "Este jogo não está na sua lista de desejos."                       |
| `PUT /order` com outro conjunto de jogos (ou mais de 30) | 422    | `jogo_ids`             | "A lista enviada não corresponde à sua lista de desejos."           |
| `ordem` do histórico inválida                            | 422    | `ordem`                | "Ordem inválida: use data ou valor."                                |
| `direcao` do histórico inválida                          | 422    | `direcao`              | "Direção inválida: use desc ou asc."                                |

Nos 422, o `detail` é "Os dados enviados são inválidos." e a mensagem fixa da tabela vem em `errors[].mensagem`, com o `campo`. `jogo_id` não inteiro → 422 "jogo_id precisa ser um número inteiro". Sem login → 401.

## Critérios de aceite

- **Dado** o `qa_user` (3 linhas no histórico), **quando** abro o perfil, **então** o histórico mostra 3 linhas em "Página 1 de 1".
- **Dado** um histórico com 11 linhas, **quando** abro a página 2, **então** vejo 1 linha e "Página 2 de 2".
- **Dado** um histórico com 11 linhas, **quando** peço `pagina=3`, **então** recebo 200 com `itens: []`.
- **Dado** o histórico ordenado por valor, **quando** olho os dois sentidos, **então** as linhas sem valor ficam por último.
- **Dado** valores R$ 9,90 e R$ 49,90, **quando** ordeno por valor decrescente, **então** R$ 49,90 vem antes.
- **Dado** `ordem=nome`, **quando** peço o histórico, **então** recebo 422 "Ordem inválida: use data ou valor.".
- **Dado** um nome de exibição de 1 caractere ou só espaços, **quando** salvo, **então** recebo 422 "O nome de exibição precisa ter de 2 a 40 caracteres.".
- **Dado** uma bio de 161 caracteres, **quando** salvo, **então** recebo 422 "A bio pode ter no máximo 160 caracteres.".
- **Dado** `esconder_18` ligada, **quando** abro `/jogos`, **então** nenhum jogo com classificação 18 aparece, e o detalhe de um deles ainda abre pelo link.
- **Dado** uma preferência ligada, **quando** recarrego a página, **então** o toggle continua ligado.
- **Dado** um PNG de exatamente 1.048.576 bytes, **quando** envio como foto, **então** recebo 200.
- **Dado** um PNG com 1 byte a mais, **quando** envio, **então** recebo 422 "A imagem deve ter no máximo 1 MB.".
- **Dado** um arquivo de texto chamado `foto.png`, **quando** envio, **então** recebo 422 "Envie uma imagem PNG, JPEG ou WebP.".
- **Dado** um JPEG chamado `foto.txt`, **quando** envio, **então** recebo 200 e o `GET /api/profile/avatar` devolve `Content-Type: image/jpeg`.
- **Dado** um corpo acima de 10 MB, **quando** envio, **então** recebo 413 "O arquivo passa do limite de envio (10 MB).".
- **Dado** um envio sem arquivo, **quando** envio, **então** recebo 422 "Escolha uma imagem.".
- **Dado** que não tenho foto, **quando** abro `GET /api/profile/avatar`, **então** recebo 404 "Você não tem foto de perfil.".
- **Dado** um jogo que já tenho, **quando** o adiciono à lista, **então** recebo 409 "Você já tem este jogo.".
- **Dado** um jogo na lista, **quando** o adiciono de novo, **então** recebo 409 "Este jogo já está na sua lista de desejos.".
- **Dado** 30 jogos na lista, **quando** adiciono o 31º, **então** recebo 409 "Sua lista de desejos está cheia (30 jogos).".
- **Dado** 3 jogos na lista, **quando** mudo a ordem e recarrego, **então** a ordem nova continua.
- **Dado** um `PUT /api/wishlist/order` com um jogo que não está na lista, **quando** envio, **então** recebo 422 "A lista enviada não corresponde à sua lista de desejos.".
- **Dado** um jogo na lista, **quando** pago um pedido com ele como compra (cartão ou Pix confirmado), **então** ele sai da lista; com cartão recusado, Pix aguardando ou aluguel, continua.
- **Dado** um pedido misto (um jogo comprado e outro alugado, ambos na lista), **quando** o pedido é pago, **então** só o comprado sai.
- **Dado** um jogo que entrou na lista e saiu depois, **quando** vejo o histórico, **então** a linha "Adicionou <jogo>" continua.
- **Dado** a biblioteca com "Noite sem Lua" e "Torres de Cristal", **quando** busco "noite", **então** só o primeiro aparece; com "zzz", vejo "Nenhum jogo encontrado para "zzz".".
- **Dado** um jogo com acesso, **quando** uso "Jogar", **então** abro `/jogar/{slug}` com o iframe do minijogo; após 10 cliques, vejo "Você venceu!" e "Pontuação: 10" na tela.
- **Dado** um jogo sem acesso, **quando** abro `/jogar/{slug}`, **então** vejo a mensagem da API e "Voltar à biblioteca", sem iframe.
- **Dado** uma tela de 390 px de largura, **quando** abro o histórico, **então** vejo cartões, sem rolagem horizontal.
- **Dado** nome e bio editados, `esconder_18` ligada, foto enviada e 3 jogos na lista, **quando** faço o reset, **então** o perfil volta aos padrões, a foto some (404), `GET /api/games` volta ao total 40, a lista fica vazia e o histórico tem as 3 linhas iniciais.
