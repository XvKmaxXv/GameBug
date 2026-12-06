# GameBug — Etapa 6: Área do usuário
## Documento de design

> Complementa o design geral (`2026-11-28-site-jogos-qa-design.md`) e os das Etapas 1 a 5, que continuam valendo. Registra as decisões de 2026-12-06. Onde houver divergência, vale este.

---

## 1. Intenção e porquê

A Etapa 6 entrega a **área do usuário**:
- a biblioteca completa, com busca, ordenação e um "Jogar" que abre o jogo de verdade, numa tela com **iframe**;
- o **perfil**, com dados, preferências em toggles, **avatar** por upload e um **histórico em tabela** com ordenação e paginação;
- a **lista de desejos**, que se reordena **arrastando**;
- o **cartão do jogador**, um componente em **Shadow DOM**;
- a **responsividade** das telas novas.

É a área dos **componentes difíceis de automatizar**: iframe, Shadow DOM, drag-and-drop, upload de arquivo, toggles, tabela com ordenação e paginação, e layouts que mudam no celular. Ela existe para treinar localizadores e interações que quebram suítes reais, mais os bugs típicos de perfil e de lista: preferência que não salva, ordem que não persiste, validação de upload e paginação que repete itens.

O Matheus delegou tudo ao construtor ("pode fazer tudo sem pedir"). As regras abaixo são escolhas do construtor.

## 2. Objetivos, não objetivos e anti-objetivos

**Objetivos**
- Biblioteca: busca por nome e ordenação nas três abas; "Jogar" leva à tela do jogo (`/jogar/:slug`), que mostra um minijogo dentro de um iframe.
- Perfil (`/perfil`): nome de exibição e bio, três preferências em toggles, avatar (enviar, trocar, remover), histórico em tabela.
- Lista de desejos (`/lista-de-desejos`): adicionar pelo detalhe do jogo, remover, reordenar arrastando (mouse, toque e teclado), comprar a partir da lista.
- Cartão do jogador em Shadow DOM, no perfil, com um toggle "Perfil público".
- Responsividade das telas novas: histórico vira lista de cartões no celular; biblioteca, lista de desejos e tela do jogo usáveis no celular (o painel de filtros do catálogo no celular já existe desde a Etapa 2).
- Os 12 bugs da seção 7, cada um reproduzível e com teste interno ligado e desligado, num usuário novo, o `profile_bug_user`.
- Documentação oficial (`docs/produto/08-area-do-usuario.md`) antes do código, mais o guia de teste, o gabarito e o Swagger atualizados.

**Não objetivos**
- Notificações e e-mails de "jogo da lista entrou em promoção" (Etapa 7).
- Perfil público visível a outras pessoas (o toggle só guarda a preferência).
- Trocar senha ou e-mail pelo perfil (fica para o polimento, se o Matheus quiser).
- Recortar ou redimensionar o avatar no navegador.
- Pontuação do minijogo salva no servidor.
- As pendências das revisões das Etapas 0 a 5 (ficam para a etapa de polimento).

**Anti-objetivos**
- Um bug que aparece para o `qa_user`, para uma conta do cadastro ou com `BUGS_ENABLED=false`.
- Um upload que aceita arquivo que não é imagem (pela assinatura do conteúdo, não pela extensão) para o `qa_user`.
- `data-testid` em telas marcadas "sem nada", ou qualquer pista de bug ativo no navegador.
- Shadow DOM fechado (`mode: "closed"`): impediria qualquer automação. O cartão usa `open`, que é o caso real de treino.
- Arrastar que só funciona com mouse para o `qa_user`.

## 3. Restrições

- Valem todas as regras do `CLAUDE.md` e das etapas anteriores (bugs só por `isActive` e `presentationId`, Problem Details com 422 na validação, Swagger com `openapi:check`, `check:bundle`, commits sem atribuição).
- Tudo desta etapa exige login (401 sem sessão). Telas novas sem login levam a `/login?volta=<tela>`.
- Tudo é da caixa de areia da sessão. O reset apaga perfil editado, avatar e lista de desejos, e volta preferências e nome ao estado inicial.
- Datas pelo relógio da sessão, em horário de Brasília, com as funções da Etapa 4.

## 4. Abordagens consideradas (escolhas do construtor)

- **Tela do jogo com iframe de um documento próprio (escolhida).** O minijogo é uma página HTML separada do mesmo site (`/player/index.html`, uma entrada a mais do Vite), carregada num `<iframe>` pela tela `/jogar/:slug`. Conversa com a tela por `postMessage`. É o caso real: `frameLocator` no Playwright, troca de contexto no Selenium.
  - *Descartada:* `srcdoc` ou blob. Funcionam, mas são menos realistas e escondem a URL do frame.
- **Shadow DOM por Custom Element nativo (escolhida).** `<gb-cartao-jogador>`, definido com `customElements.define` e `attachShadow({ mode: "open" })`, com estilo próprio dentro da sombra. O React passa os dados por atributos e escuta um evento `gb-alterar`.
  - *Descartada:* Shadow DOM fechado. Tira o treino em vez de criá-lo.
- **Arrastar com `@dnd-kit` (escolhida).** Funciona com mouse, toque e teclado (espaço para pegar, setas para mover, espaço para soltar) e anuncia a posição para leitores de tela. É a biblioteca mais usada em React.
  - *Descartada:* drag-and-drop nativo do HTML5. Não funciona com toque nem com teclado.
- **Avatar guardado no banco, por caixa de areia (escolhida).** Bytes na tabela, servidos por `GET /api/profile/avatar`. Some no reset, como o resto.
  - *Descartada:* arquivo em disco. Complicaria o isolamento e o Docker.
- **Histórico calculado na leitura (escolhida).** Junta, em uma lista, os pedidos (`GB-XXXX`), as cobranças da assinatura (`AS-XXXX`) e as adições à lista de desejos. Não precisa de tabela nova nem mexe nas Etapas 3 a 5.

## 5. O produto (regras corretas)

### 5.1 Biblioteca completa

- As três abas (Comprados, Alugados, Do plano) continuam como nas Etapas 3 a 5.
- **Busca** por nome (sem diferenciar maiúsculas e acentos), num campo acima das abas. Vale para a aba aberta. Sem resultado: "Nenhum jogo encontrado para "<termo>"."
- **Ordenação** num combobox: "Nome (A–Z)" (padrão), "Nome (Z–A)", "Adicionados recentemente".
  - "Adicionados recentemente" usa a data em que o jogo entrou na biblioteca. Para alugados, o início do aluguel.
- Busca e ordenação ficam na URL (`?busca=&ordem=&aba=`), para dar para abrir direto.
- A busca e a ordenação são da tela; a API da biblioteca não muda.
  - Para os do plano, que não têm data, "Adicionados recentemente" usa a ordem por nome.
- **"Jogar"** (na biblioteca e no detalhe do jogo) passa a só navegar para `/jogar/:slug`; quem chama `POST /api/library/{id}/play` é a tela do jogo. O botão "Jogar" desativado continua desativado nos mesmos casos de hoje.

### 5.2 Tela do jogo (`/jogar/:slug`)

- Ao abrir, a tela resolve o jogo por `GET /api/games/{slug}` (a rota já aceita slug) e chama `POST /api/library/{id}/play`. Com 200, mostra:
  - o nome do jogo e "Jogando agora";
  - o tempo de jogo (mm:ss, contando desde a abertura);
  - um `<iframe title="Jogo: <nome>">` com o minijogo;
  - a pontuação recebida do iframe: "Pontuação: N";
  - o botão "Sair do jogo", que volta à biblioteca.
- Com 403 ou 404 do `play` (sem acesso, aluguel vencido, assinatura pendente...), mostra a mensagem da API e um link "Voltar à biblioteca", sem iframe. Slug inexistente (404 no `GET /api/games/{slug}`): a página de não encontrado.
- **Minijogo** (dentro do iframe, `/player/index.html?jogo=<slug>`): capa do jogo, nome, "Pontos: 0" e o botão "Clique para pontuar". Cada clique soma 1 ponto e manda `{ tipo: "pontuacao", pontos }` para a tela por `postMessage`. Um botão "Pausar"/"Continuar" para de aceitar cliques. Ao chegar a 10 pontos, mostra "Você venceu!".
- A tela só aceita mensagens da mesma origem.

### 5.3 Perfil (`/perfil`)

**Dados**

| Campo | Regra |
| --- | --- |
| Nome de exibição | Obrigatório, 2 a 40 caracteres depois de tirar os espaços das pontas. Começa igual ao nome de usuário (usuários de teste) ou ao nome do cadastro cortado nos 40 primeiros caracteres (o cadastro aceita até 60) |
| Bio | Opcional, até 160 caracteres. Contador "N/160" |
| Usuário / e-mail | Só leitura. Usuário de teste mostra o nome de usuário; conta do cadastro mostra o e-mail |

- Botão "Salvar". Sucesso: toast "Perfil atualizado." Erro: mensagem no campo.

**Preferências** (toggles, salvam na hora, sem botão):

| Preferência | Padrão | Efeito |
| --- | --- | --- |
| Receber ofertas por e-mail | desligada | Só guarda (os e-mails vêm na Etapa 7) |
| Avisos de aluguel e assinatura | ligada | Só guarda (Etapa 7) |
| Esconder jogos 18+ | desligada | Ligada: a listagem e a busca do catálogo (`GET /api/games`) e as seções da home (`GET /api/home`) não mostram jogos com classificação "18" para esta sessão. O detalhe do jogo continua abrindo pelo link; biblioteca e lista de desejos não mudam |

- Cada toggle mostra o estado salvo. Se a gravação falhar, volta ao estado anterior e mostra o erro.

**Avatar**
- "Enviar foto" abre o seletor de arquivo (`<input type="file" accept="image/png,image/jpeg,image/webp">`, com rótulo).
- Aceita **PNG, JPEG ou WebP**, reconhecidos pela assinatura do conteúdo (não pela extensão nem pelo tipo informado), de até **1 MB** (1.048.576 bytes).
- Erros (422, campo `arquivo`): "Envie uma imagem PNG, JPEG ou WebP." e "A imagem deve ter no máximo 1 MB." Sem arquivo: "Escolha uma imagem.". O tamanho é conferido antes do tipo.
- **Teto do envio: 10 MB.** A API lê no máximo 10 MB; acima disso responde **413** em Problem Details, "O arquivo passa do limite de envio (10 MB).". O nginx do Docker passa a aceitar corpos de até 11 MB (hoje 5 MB), para o 413 vir da API.
- Mostra uma prévia e "Enviando..." durante o envio. Sucesso: a foto aparece no perfil e no menu do usuário no cabeçalho.
- "Remover foto" volta às iniciais do nome de exibição.

**Histórico** (tabela "Histórico da conta")
- Linhas:
  - **pedidos** (tipo "Pedido", número `GB-XXXX`, valor total, status do pedido como em `/pedidos`). Descrição: os nomes dos jogos na ordem do pedido, separados por ", ", até 3; com mais, "e mais N". Pedidos de compra, de aluguel e mistos entram igual;
  - **cobranças da assinatura** (tipo "Assinatura", número `AS-XXXX`, valor, "Aprovada"/"Recusada"). Descrição: "Assinatura", "Renovação", "Upgrade" ou "Pagamento da pendência", seguido de " — plano Básico/Premium";
  - **adições à lista de desejos** (tipo "Lista de desejos", sem número, sem valor, sem status, descrição "Adicionou <jogo>"). Cada adição fica registrada mesmo que o jogo saia da lista depois (remover ou comprar não apaga a linha). O reset apaga os registros.
- Colunas: Data, Tipo, Número, Descrição, Valor, Status.
- **Ordenação** clicando no cabeçalho de Data ou Valor (alterna crescente/decrescente, com `aria-sort`). Padrão: Data decrescente. Ordenar por valor deixa as linhas sem valor por último, nos dois sentidos. Empate: data decrescente.
- **Paginação**: 10 linhas por página, com "Anterior", "Próxima" e "Página N de M". Sem linhas: "Nada por aqui ainda."
- A tela pede cada página à API (`GET /api/profile/history`).

### 5.4 Cartão do jogador (Shadow DOM)

- No topo do perfil, o elemento `<gb-cartao-jogador>` com Shadow DOM aberto mostra o avatar (ou as iniciais), o nome de exibição, "Membro desde DD/MM/AAAA" (início da sessão) e três números:
  - jogos na biblioteca: jogos diferentes com acesso agora (comprados, aluguéis ativos e do plano com acesso, sem repetir);
  - jogos na lista de desejos;
  - pedidos: todos os pedidos da caixa de areia, em qualquer status.
- Dentro da sombra há um toggle "Perfil público" (padrão desligado), com rótulo e `role="switch"`. Mudar o toggle grava a preferência `perfil_publico` (mesma rota das preferências) e mostra "Salvo" dentro do cartão.
- Nada do cartão tem `data-testid`: o treino é localizar dentro da sombra por papel e texto.

### 5.5 Lista de desejos (`/lista-de-desejos`)

- **Adicionar:** no detalhe do jogo, o botão "Adicionar à lista de desejos" (com login). Já na lista: "Na sua lista de desejos" (clicar remove). Sem login: leva ao login.
- **Não entra:** jogo já comprado → 409 "Você já tem este jogo." Jogo já na lista → 409 "Este jogo já está na sua lista de desejos." Limite de **30** jogos → 409 "Sua lista de desejos está cheia (30 jogos).". Jogo inexistente → 404.
- Alugados e do plano podem entrar, já que não são do usuário para sempre.
- **Cada item:** posição, capa (desenhada pelo slug), nome, preço atual (com a promoção, se houver, e o preço antigo riscado), selo "Em promoção", data em que entrou, "Adicionar ao carrinho" (compra) e "Remover".
- **Novo item** entra no fim da lista.
- **Reordenar:** arrastar pela alça "Arrastar <nome>" (mouse e toque) ou pelo teclado (foco na alça, espaço para pegar, setas, espaço para soltar, Esc cancela). A ordem salva na hora (`PUT /api/wishlist/order`) e sobrevive ao recarregar. Se a gravação falhar, a lista volta à ordem anterior e mostra o erro.
- **Comprar remove:** quando um pedido com o jogo como compra é pago (cartão ou Pix confirmado), o jogo sai da lista. Aluguel não remove.
- Lista vazia: "Sua lista de desejos está vazia." com link para `/jogos`.
- **Cabeçalho:** o menu do usuário ganha "Perfil" e "Lista de desejos", e mostra o nome de exibição e o avatar (ou as iniciais). Para isso, `GET /api/auth/me` ganha `nome_exibicao` e `tem_avatar`; o `data-testid` atual (`header-usuario`) continua, agora com o nome de exibição.

### 5.6 Responsividade

- **Catálogo:** o painel lateral de filtros no celular já existe desde a Etapa 2 (`04-catalogo.md`) e **não muda**.
- **Biblioteca:** no celular, busca e ordenação ficam uma embaixo da outra, e as abas rolam na horizontal.
- **Histórico:** abaixo de 640 px, cada linha vira um cartão com os mesmos dados; ordenação por um combobox "Ordenar por" e a mesma paginação.
- **Lista de desejos:** no celular, um item por linha, com a alça de arrastar à esquerda (arrastar por toque).
- **Tela do jogo:** o iframe ocupa a largura toda, com proporção 16:9.
- O menu "hambúrguer" do cabeçalho já existe; ganha "Perfil" e "Lista de desejos".

### 5.7 Estado inicial

- Nome de exibição: o nome de usuário (teste) ou o do cadastro. Bio vazia. Sem avatar.
- Preferências: ofertas desligada, avisos ligada, esconder 18+ desligada, perfil público desligado.
- Lista de desejos vazia.
- Histórico: só o que as outras áreas já criam. Usuários de teste começam com **3 linhas** (os pedidos iniciais `GB-0001`, `GB-0002` e `GB-0003` da Etapa 3); contas do cadastro começam vazias. Para chegar à página 2 com um usuário de teste, bastam 8 adições à lista de desejos.
- O reset volta tudo isso.

### 5.8 API

Tags novas **"Perfil"** e **"Lista de desejos"**.

| Rota | O que faz |
| --- | --- |
| `GET /api/profile` | `{ usuario, email, nome_exibicao, bio, tem_avatar, membro_desde, preferencias: { ofertas_email, avisos, esconder_18, perfil_publico }, contagem: { biblioteca, lista_desejos, pedidos } }` |
| `PATCH /api/profile` | `{ nome_exibicao?, bio?, preferencias?: { ...parcial } }` → 200 com o perfil |
| `POST /api/profile/avatar` | `multipart/form-data`, campo `arquivo` → 200 com o perfil |
| `GET /api/profile/avatar` | A imagem, com o `Content-Type` certo e `Cache-Control: no-store`. Sem avatar → 404 "Você não tem foto de perfil." |
| `DELETE /api/profile/avatar` | 204 (também sem avatar) |
| `GET /api/profile/history` | `?pagina=1&ordem=data|valor&direcao=desc|asc` → `{ itens, pagina, por_pagina: 10, total, total_paginas }` |
| `GET /api/wishlist` | Itens em ordem: `{ jogo_id, slug, nome, posicao, preco, preco_original, em_promocao, adicionado_em }` |
| `POST /api/wishlist` | `{ jogo_id }` → 201 com o item |
| `DELETE /api/wishlist/{jogo_id}` | 204. Fora da lista → 404 "Este jogo não está na sua lista de desejos." |
| `PUT /api/wishlist/order` | `{ jogo_ids: [...] }` com exatamente os jogos da lista → 200 com a lista. Conjunto diferente → 422 "A lista enviada não corresponde à sua lista de desejos." |
| `GET /api/games`, `GET /api/home` e `GET /api/games/{id}` | Com login, `GET /api/games` e `GET /api/home` respeitam `esconder_18`; o detalhe ganha `na_lista_desejos` |
| `GET /api/auth/me` | Ganha `nome_exibicao` e `tem_avatar` |

- Item do histórico: `{ data, tipo: "pedido"|"assinatura"|"lista_desejos", numero, descricao, valor, status }` (`numero`, `valor` e `status` null quando não se aplicam).
- Validação → **422**: nome fora de 2–40, bio acima de 160, preferência não booleana, `pagina` < 1, `ordem`/`direcao` fora da lista, `jogo_id` não inteiro.
- `pagina` acima da última → 200 com `itens: []`.

## 6. Localizadores (registro interno)

| Tela | Classificação |
| --- | --- |
| `/perfil` (dados, preferências, avatar, histórico) | sem `data-testid` |
| Cartão do jogador (Shadow DOM) | sem `data-testid` |
| `/lista-de-desejos` | com `data-testid` |
| `/jogar/:slug` e o minijogo do iframe | sem `data-testid` |
| Busca e ordenação da biblioteca | sem `data-testid`, como `/biblioteca` |

## 7. Bugs da área

Todos de escopo `sessao`, no **pacote `profile`** (os 12, para o usuário novo **`profile_bug_user`**) e no sorteio do `chaos_user`.

| Código interno | Tipo | Severidade | Sintoma público | O que acontece |
| --- | --- | --- | --- | --- |
| `PRF_ORDEM_NAO_SALVA` | funcional (API) | alta | "Lista de desejos: nova ordem não é salva" | Quando o primeiro item da ordem enviada a `PUT /api/wishlist/order` é diferente do primeiro atual, a API responde 200 com a nova ordem, mas não grava nada. Ao recarregar, a lista volta inteira à ordem antiga. Trocas que não mexem no primeiro item salvam normalmente |
| `PRF_AVATAR_SEM_LIMITE` | validação (API) | média | "Perfil: foto acima do limite é aceita" | O avatar aceita imagens de até 5 MB (o limite documentado é 1 MB). Acima de 5 MB, o 422 normal |
| `PRF_PREFERENCIA_NAO_PERSISTE` | funcional (API) | média | "Perfil: preferência de ofertas não fica salva" | Mudar `ofertas_email` responde 200 com o valor novo, mas não grava: `GET /api/profile` devolve o valor antigo e, ao recarregar, o toggle volta. As outras preferências salvam |
| `PRF_HISTORICO_VALOR_TEXTO` | cálculo (API) | média | "Histórico: ordenação por valor errada" | Ordenar o histórico por valor compara o valor formatado como texto ("R$ 9,90" depois de "R$ 49,90" na ordem decrescente) |
| `PRF_HISTORICO_PAGINA_REPETE` | api | alta | "Histórico: página seguinte repete um item" | Da página 2 em diante, a página começa no último item da anterior; o último item da lista nunca aparece |
| `PRF_NOME_UM_CARACTERE` | validação (API) | baixa | "Perfil: nome de exibição curto demais é aceito" | O nome de exibição aceita 1 caractere e também só espaços (vira vazio) |
| `PRF_DESEJO_DUPLICADO` | funcional (API) | média | "Lista de desejos: o mesmo jogo entra duas vezes" | Adicionar um jogo que já está na lista responde 201 e cria um item repetido no fim |
| `PRF_PROMO_IGNORADA` | cálculo (API) | média | "Lista de desejos: preço sem a promoção" | A lista de desejos mostra o preço cheio de um jogo em promoção, com `em_promocao: false` |
| `PRF_JOGO_TROCADO_NO_IFRAME` | visual (frontend) | alta | "Jogar: o jogo aberto é outro" | A tela do jogo monta a URL do iframe com o jogo anterior ao aberto na biblioteca (a união das três abas, sem repetir, por nome; o primeiro dá a volta para o último). O título da tela fica certo; a capa e o nome dentro do minijogo, e o `?jogo=` do iframe, são do outro jogo. Com 1 jogo só na biblioteca, não aparece |
| `PRF_ARRASTAR_SEM_TECLADO` | acessibilidade (frontend) | média | "Lista de desejos: não dá para reordenar pelo teclado" | A alça de arrastar não recebe foco e o teclado não move os itens; mouse e toque funcionam |
| `PRF_REMOVE_ITEM_ERRADO` | funcional (frontend) | alta | "Lista de desejos: remover tira outro jogo" | "Remover" num item remove o item de baixo; no último, remove o primeiro |
| `PRF_HISTORICO_TRANSBORDA` | visual (frontend) | baixa | "Histórico: tabela estoura a tela no celular" | Abaixo de 640 px, o histórico continua como tabela (não vira cartões) e a página ganha rolagem horizontal |

- Os de frontend (`PRF_JOGO_TROCADO_NO_IFRAME`, `PRF_ARRASTAR_SEM_TECLADO`, `PRF_REMOVE_ITEM_ERRADO`, `PRF_HISTORICO_TRANSBORDA`) ganham `presentationId` aleatórios e nomes neutros no web.
- O catálogo sorteável passa a ter **62 bugs** (50 + 12). As seeds documentadas mudam de sorteio de novo; o guia de teste avisa.
- O pacote `profile` só tem bugs desta área.
- O gabarito (`apps/api/src/bugs/README.md`) documenta como reproduzir cada um (ex.: `PRF_HISTORICO_PAGINA_REPETE`: com o `profile_bug_user`, adicionar 8 jogos à lista de desejos e abrir a página 2 do histórico).
- Os tipos usam os que o catálogo já tem; os de layout no celular são `visual`.

## 8. Documentação

- `docs/produto/08-area-do-usuario.md`, **antes do código**: as regras da seção 5, mensagens e critérios de aceite. Só o comportamento correto.
- `docs/produto/04-catalogo.md`: "Esconder jogos 18+" (listagem e home) e `na_lista_desejos`.
- `docs/produto/01-autenticacao.md`: `nome_exibicao` e `tem_avatar` no `/api/auth/me`.
- `docs/produto/05-carrinho-e-compra.md`: comprar remove o jogo da lista de desejos.
- `docs/produto/06-aluguel.md` e `07-assinatura.md`: "Jogar" leva à tela do jogo.
- `docs/produto/90-guia-de-teste.md`: o `profile_bug_user`, como passar de 10 linhas no histórico, arquivos de teste para o avatar e a observação sobre as seeds (62 bugs).
- Swagger: tags "Perfil" e "Lista de desejos", upload documentado como `multipart/form-data`, exemplos e todos os status; `openapi.json` atualizado.

## 9. Critério de pronto

- O `qa_user` e uma conta do cadastro funcionam 100% conforme a documentação.
- Cada um dos 12 bugs é reproduzível pelo `profile_bug_user` e tem teste interno ligado e desligado (inclusive com `BUGS_ENABLED=false`).
- Os bugs das Etapas 2 a 5 continuam iguais para os seus usuários.
- O reset volta perfil, avatar, preferências e lista de desejos ao estado inicial.
- `check:bundle` limpo, Swagger completo, `openapi:check` passa, `docker compose up` sobe do zero, smoke OK.
- No navegador, sem erros de JavaScript, no desktop e num viewport de celular (390×844): busca e ordenação da biblioteca, "Jogar" abrindo o minijogo e a pontuação chegando à tela, editar perfil, os três toggles, enviar/trocar/remover avatar (inclusive um arquivo inválido e um grande), histórico com ordenação e duas páginas, cartão do jogador e o toggle dentro da sombra, lista de desejos (adicionar, reordenar com mouse e teclado, recarregar, remover, comprar e ver sair da lista), histórico em cartões no celular, reset.

## 10. Deixado para o construtor

- Esquema das tabelas (perfil, avatar, lista de desejos).
- Visual do minijogo e do cartão do jogador.
- Textos exatos, desde que escritos na documentação antes.
- Como o `profile_bug_user` entra na seed (como os outros usuários fixos).

## 11. Decisões do construtor depois da checagem

Escolhas feitas pelo construtor (o Matheus delegou), registradas para conferência:
- O painel de filtros do catálogo no celular fica como está desde a Etapa 2. O bug de layout no celular passou a ser o do histórico (`PRF_HISTORICO_TRANSBORDA`).
- Histórico: pedidos viram uma linha "Pedido" (compra, aluguel ou misto); as adições à lista de desejos ficam registradas mesmo depois de o jogo sair da lista.
- Usuários de teste começam com 3 linhas no histórico (os pedidos iniciais).
- Nome de exibição inicial de conta do cadastro: os 40 primeiros caracteres do nome.
- Avatar: teto de envio de 10 MB na API (413), nginx a 11 MB.
- "Jogar" só navega; a tela do jogo chama `play` e trata 403/404.
- `/api/auth/me` ganha `nome_exibicao` e `tem_avatar` para o cabeçalho.
- "Esconder jogos 18+" vale para a listagem, a busca e a home.
- A lista de desejos não manda `capa` na API: a capa é desenhada no navegador pelo `slug`, como em todo o site.
- "Adicionados recentemente" na aba "Do plano" usa a ordem por nome (vale a linha da seção 5.1).
