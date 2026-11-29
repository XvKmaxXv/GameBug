# GameBug — Etapa 2: Catálogo
## Documento de design

> Complementa o design geral (`2026-11-28-site-jogos-qa-design.md`) e o da Etapa 1, que continuam valendo. Registra as decisões tomadas com o Matheus em 2026-11-29. Onde houver divergência, vale este.

---

## 1. Intenção e porquê

A Etapa 2 entrega a **vitrine**: o catálogo de jogos fictícios, com home, listagem com busca, filtros, ordenação e rolagem infinita, detalhe do jogo e avaliações. É a área com mais componentes de tela difíceis de automatizar:
- caixas de seleção, lista suspensa e controle deslizante;
- rolagem infinita, carrossel e galeria;
- esqueleto de carregamento;
- painel lateral no celular.

Isso atende ao objetivo principal do Matheus: treinar automação web.

Ela também dá bugs, enfim, aos três usuários de tipo: `visual_bug_user`, `slow_user` e `flaky_user`. E faz o sorteio do `chaos_user` variar de verdade.

## 2. Objetivos, não objetivos e anti-objetivos

**Objetivos**
- 40 jogos fictícios, iguais em toda instalação, com capas geradas pelo próprio site.
- Home com carrossel de destaques, "Em promoção" e "Mais bem avaliados".
- Listagem `/jogos` com:
  - busca;
  - filtros: gênero em caixas de seleção, plataforma em lista suspensa, preço máximo em controle deslizante;
  - ordenação;
  - rolagem infinita na tela e paginação na API.
- Detalhe `/jogos/:id`, com galeria, preços, informações e avaliações; avaliar exige login.
- Os 10 bugs da seção 6, cada um reproduzível e com teste interno ligado e desligado.
- Documentação oficial (`docs/produto/04-catalogo.md`) antes do código, mais o guia de teste e o Swagger atualizados.

**Não objetivos**
- Carrinho, compra, aluguel e assinatura (Etapas 3 a 5). Os botões "Comprar" e "Alugar" aparecem **desativados, com "Em breve"**.
- Lista de desejos (Etapa 6).
- Admin do catálogo (Etapa 8).

**Anti-objetivos**
- Marca, nome ou imagem que lembre um jogo real.
- Um bug que aparece para o `qa_user`, para um visitante sem login ou com `BUGS_ENABLED=false`.
- O total da listagem ou a ordenação variando entre execuções (o catálogo é fixo e a ordem é sempre definida).
- Testes paralelos vendo as avaliações uns dos outros.

## 3. Restrições

- Valem todas as regras do `CLAUDE.md` e das Etapas 0 e 1:
  - bugs só em `apps/api/src/bugs/`, consultados por `isActive(alvo, código, env)`;
  - bugs de frontend só por `presentationId`, no módulo `apps/web/src/presentation/`;
  - Problem Details, com validação → 422;
  - Swagger completo e `openapi.json` conferido;
  - `check:bundle` limpo;
  - commits sem atribuição do Claude.
- O catálogo é **aberto, sem login**. As rotas de catálogo aceitam uma sessão **opcional** (escolha do construtor, vinda da revisão):
  - **sem token nem cookie:** visitante anônimo, sem bugs e sem relógio;
  - **token válido:** a sessão vale para os bugs e para o relógio, e a requisição conta como atividade, como em qualquer rota com login (inatividade e duração máxima aplicadas);
  - **token presente, mas vencido, adulterado ou de sessão encerrada:** **401** "Sessão expirada ou inválida.", como nas rotas com login. Assim o site renova o token sozinho e o usuário logado não vira "anônimo" sem perceber (o que faria um `slow_user` perder o bug no meio da navegação). Se a renovação falhar, vale o fluxo de sessão expirada da Etapa 1.
- **Variações de frontend do catálogo só valem com login:** o site só aplica os `presentationId` do catálogo quando o estado é "logado". As flags guardadas no `localStorage` para o aviso de sessão expirada da Etapa 1 não podem fazer um visitante anônimo ver bug do catálogo.

## 4. Abordagens consideradas (escolhas do construtor; o Matheus delegou)

- **Catálogo no banco, carregado na subida a partir de uma lista fixa no código (escolhida).** A carga é idempotente (insere ou atualiza pelos ids fixos). A busca, os filtros, a ordenação e a paginação são consultas ao banco. As Etapas 3 a 5 vão ligar carrinho, pedidos e aluguéis aos jogos.
  - *Descartada:* lista só em memória. Não dá para ligar aos dados das próximas etapas.
- **Capas em SVG geradas por código (escolhida).** Cada jogo tem uma "receita" fixa (paleta, formas, posição do título), e o mesmo código desenha a capa e as 3 imagens da galeria. Não há arquivos binários nem risco de marca.
  - *Descartada:* PNGs gerados uma vez e versionados. Pesam no repositório.
- **Promoções relativas ao início da sessão (escolhida).** Cada promoção tem uma duração em dias contada a partir do início da sessão, no relógio do produto. Toda sessão começa com as promoções ativas, e avançar o relógio as encerra de forma reproduzível.
  - *Descartada:* datas fixas no calendário. Venceriam de verdade um dia e quebrariam os testes.

## 5. O produto

### 5.1 Os jogos

- **40 jogos** com ids fixos e um `slug` (ex.: `cavaleiros-da-aurora`).
- **Gêneros (8):** Ação, Aventura, RPG, Estratégia, Corrida, Esporte, Puzzle e Terror. Cada jogo tem **1 ou 2 gêneros**.
- **Plataformas (4):** PC, Console, Portátil e Celular. Cada jogo está em **1 a 4 plataformas**.
- **Classificação indicativa:** Livre, 10, 12, 14, 16 ou 18.
- **Preço de compra** entre R$ 19,90 e R$ 299,90. Pelo menos 3 jogos custam exatamente **R$ 100,00** (por causa do bug do filtro) e pelo menos 5 custam **R$ 100,00 ou mais** (por causa do bug do preço cortado).
- **Preço de aluguel** por 3, 7 e 14 dias. Fica guardado já nesta etapa e aparece no detalhe como informação; o uso é da Etapa 4.
- **Planos que incluem o jogo:** nenhum, Básico ou Premium (Premium inclui tudo o que o Básico inclui). Fica guardado e aparece no detalhe como "Incluso no plano X"; o uso é da Etapa 5.
- **Nota média** de 0 a 5, com uma casa decimal, calculada das avaliações que a sessão vê (seção 5.5). Pelo menos 2 jogos têm média exatamente 4,5, e há empates de nota (por causa do bug das estrelas e da regra de desempate).
- **Data de lançamento**, descrição (2 a 4 frases), capa e galeria de 3 imagens.
- **Promoção:** 8 jogos têm preço promocional e uma duração (de 1 a 7 dias). A promoção está ativa enquanto `agora < início da sessão + duração`, no relógio do produto. Para visitantes sem login, as promoções estão **sempre ativas**.
- **Destaque:** 5 jogos são "destaques" e aparecem no carrossel da home.
- Tudo é fictício. Os nomes são inventados e conferidos para não lembrar títulos reais.

### 5.2 Listagem (`/jogos`) e `GET /api/games`

| Parâmetro | Regra |
| --- | --- |
| `busca` | Texto de até 80 caracteres. Procura no nome e na descrição, sem diferenciar maiúsculas nem acentos |
| `genero` | Repetível (`genero=acao&genero=rpg`). Traz jogos que têm **qualquer um** dos gêneros marcados |
| `plataforma` | Uma só (ou nenhuma = todas) |
| `preco_max` | Número de 0 a 300. Traz jogos com preço vigente (promocional, se ativo) **menor ou igual** a ele |
| `ordem` | `relevancia` (padrão), `menor_preco`, `maior_preco`, `nota`, `lancamento` ou `nome` |
| `pagina`, `tamanho` | `pagina` começa em 1; `tamanho` vai de 1 a 48, padrão 12 |

- **Critérios (escolha do construtor):**
  - `menor_preco` e `maior_preco` usam o **preço vigente** (o promocional, se ativo), como o filtro `preco_max`. Avançar o relógio para depois de uma promoção muda a ordem, e isso é esperado e documentado;
  - `nota` vai da **maior para a menor** e compara a nota **arredondada a uma casa** (a mesma que aparece na tela), então 4,46 e 4,54 empatam em 4,5;
  - `lancamento` vai do **mais novo para o mais antigo**;
  - `nome` vai de A a Z, sem diferenciar maiúsculas nem acentos.
- **Desempate:** em toda ordenação, jogos iguais no critério ficam por **nome, de A a Z**.
  - `relevancia` sem busca: os destaques primeiro, depois por nome.
  - `relevancia` com busca: nome que contém a busca antes de descrição que contém, depois por nome.
- **Resposta:** `{ itens: [...], pagina, tamanho, total, total_paginas }`.
  - Cada item traz id, slug, nome, gêneros, plataformas, classificação, preço, preço promocional (ou null), se está em promoção e a nota média.
- **Erros:** parâmetro inválido (gênero ou plataforma inexistente, `preco_max` fora da faixa, `tamanho` acima de 48, `ordem` desconhecida, `pagina` menor que 1) → **422** com os campos. Uma página além da última → **200** com `itens: []`.
- **Tela:**
  - a busca dispara 300 ms depois de parar de digitar;
  - filtros e ordenação ficam na URL (`/jogos?genero=acao&ordem=nota`), então recarregar mantém o estado;
  - **rolagem infinita**: carrega 12 por vez ao chegar perto do fim. Para quando uma página vem com **menos itens que o tamanho** (ou vazia), e não pelo `total`, e então mostra "Fim da lista";
  - um contador "N jogos encontrados" usa o `total`;
  - sem resultados, aparece "Nenhum jogo encontrado" com o botão "Limpar filtros";
  - no celular, os filtros ficam num painel lateral aberto pelo botão "Filtros";
  - cada card tem capa, nome, estrelas, preço (com o original riscado em promoção) e leva ao detalhe.
- **Opções dos filtros:** `GET /api/genres` e `GET /api/platforms`.
- **Home:** `GET /api/home` (seção 5.4) é uma rota própria. Ela **não** passa pela listagem, então não conta para o bug intermitente da listagem e não sofre os bugs de ordenação e de total.

### 5.3 Detalhe (`/jogos/:slug`) e `GET /api/games/{id}`

- `{id}` aceita o id ou o slug. Jogo inexistente → **404** "Jogo não encontrado.".
- A tela mostra:
  - **galeria** (capa + 3 imagens, com miniaturas clicáveis e setas);
  - nome, gêneros, plataformas, classificação (em selo), lançamento e descrição;
  - preço (promocional com o original riscado e, **só com login**, "Promoção termina em N dias", no relógio do produto. Sem login aparece só o selo "Em promoção", porque não há relógio);
  - preços de aluguel por período e "Incluso no plano Básico/Premium", só como informação;
  - os botões "Comprar" e "Alugar" **desativados**, com a dica "Em breve";
  - as avaliações.
- **Avaliações:** `GET /api/games/{id}/reviews?pagina=&tamanho=`, da mais recente para a mais antiga, 5 por página, com "Ver mais avaliações". A lista aparece com um esqueleto de carregamento enquanto chega.

### 5.4 Home (`/`)

- Os dados vêm de `GET /api/home`: `{ destaques, em_promocao, mais_bem_avaliados }`.
- **Carrossel** dos 5 destaques: troca sozinho a cada 5 s, tem setas, indicadores clicáveis e pausa ao passar o mouse ou focar.
- **"Em promoção":** os jogos em promoção agora (no relógio da sessão ou, sem login, todos os 8), por menor preço.
- **"Mais bem avaliados":** os 6 com maior nota, com desempate por nome.
- O "Em construção" da Etapa 0 sai. A home ganha também um link "Ver todos os jogos".

### 5.5 Avaliações

- **Fixas:** cada jogo vem com 3 a 8 avaliações de autores fictícios, que todos veem.
- **Da sessão:** `POST /api/games/{id}/reviews` com `{ nota: 1..5 inteiro, comentario: 1..500 caracteres }`. Exige login (401 sem sessão).
  - Uma por sessão por jogo: a segunda → **409** "Você já avaliou este jogo.".
  - A avaliação fica na **caixa de areia da sessão**: só aquela sessão a vê, e o reset (`POST /api/test/reset`) a apaga.
  - O autor aparece como o nome do usuário (`me.usuario.nome`).
- **Nota média:** a média das avaliações fixas mais as da sessão, com uma casa decimal. Sem login, só das fixas.
- **Reset:** o reset da caixa de areia apaga as avaliações da sessão e zera os contadores dos bugs intermitentes (seção 6). Este é o primeiro handler registrado na caixa de areia.
- **Tela:** um formulário no detalhe, com a nota em **radio de estrelas** (1 a 5) e o comentário com contador de caracteres. Sem login, aparece "Entre para avaliar" com o link para `/login?volta=...`.

### 5.6 Localizadores (registro interno)

| Tela | Classificação |
| --- | --- |
| `/jogos` (listagem e filtros) | com `data-testid` |
| `/jogos/:slug` (detalhe) | sem nada |
| `/` (home) | sem nada |

As telas "sem nada" continuam acessíveis: o carrossel tem região com rótulo, botões com nome e indicadores com `aria-current`.

## 6. Bugs da área (aprovados pelo Matheus)

| Código interno | Tipo | Quem tem | O que acontece |
| --- | --- | --- | --- |
| `CAT_CAPA_TROCADA` | visual (frontend) | `visual_bug_user` | O jogo de slug fixo `estrela-de-ferro` mostra a capa de `vale-dos-ecos`, na listagem e no detalhe |
| `CAT_PRECO_CORTADO` | visual (frontend) | `visual_bug_user` | No card da listagem, preços a partir de R$ 100,00 aparecem cortados ("R$ 1…"), por largura fixa sem quebra |
| `CAT_ESTRELAS_ARREDONDADAS` | visual (frontend) | `visual_bug_user` | As estrelas arredondam a nota para baixo (4,5 → 4 estrelas, sem a meia). O número ao lado continua certo |
| `CAT_BUSCA_LENTA` | desempenho (API) | `slow_user` | `GET /api/games` com `busca` não vazia responde depois de 4 s |
| `CAT_AVALIACOES_LENTAS` | desempenho (API) | `slow_user` | `GET /api/games/{id}/reviews` responde depois de 6 s |
| `CAT_LISTA_FALHA_INTERMITENTE` | intermitente (API) | `flaky_user` | A 3ª, 6ª, 9ª... chamada de `GET /api/games` da sessão responde **503** (Problem Details "Serviço indisponível"). A tela mostra o erro e o botão "Tentar novamente", que funciona |
| `CAT_AVALIACAO_DUPLICADA` | intermitente (API) | `flaky_user` | A 2ª, 4ª... avaliação enviada na sessão é gravada **duas vezes** (aparece duplicada na lista e conta duas vezes na média), e a resposta é 201 |
| `CAT_FILTRO_PRECO_EXCLUSIVO` | cálculo (API) | só sorteio do `chaos_user` | `preco_max` usa "menor que" em vez de "menor ou igual": os jogos de exatamente R$ 100,00 somem com `preco_max=100` |
| `CAT_ORDEM_NOTA_DESEMPATE` | funcional (API) | só sorteio do `chaos_user` | Em `ordem=nota`, os empates saem por nome de **Z a A** |
| `CAT_TOTAL_ERRADO` | api | só sorteio do `chaos_user` | O campo `total` vem com **1 a menos** que o real (o `total_paginas` é calculado do total errado) |

- **O que os contadores contam (escolha do construtor, vinda da revisão):**
  - `CAT_LISTA_FALHA_INTERMITENTE` conta só as chamadas de **listagem** (`GET /api/games`) **com parâmetros válidos** (um 422 não conta). O próprio 503 conta, então a tentativa seguinte, "Tentar novamente", funciona. O detalhe (`GET /api/games/{id}`) e a home não contam;
  - `CAT_AVALIACAO_DUPLICADA` conta só as avaliações **criadas com sucesso** na sessão, em qualquer jogo (um 409 ou um 422 não contam). A duplicata ignora a regra de uma por jogo;
  - os dois contadores ficam gravados na sessão, como as tentativas de renovação da Etapa 1, e o reset da caixa de areia os zera.
- `CAT_TOTAL_ERRADO` afeta o contador "N jogos encontrados" e o `total_paginas`, mas não a rolagem, que para pela página incompleta. O total errado nunca fica negativo: com zero jogos, continua 0.
- Os três de frontend ganham `presentationId` aleatórios. O código de tela só conhece esses ids, com nomes neutros.
- Os 10 são de escopo `sessao` e entram no sorteio do `chaos_user`. O catálogo sorteável passa a ter 14 bugs (4 de autenticação + 10 do catálogo).
- Os pacotes ficam assim:
  - `visual` = os 3 visuais;
  - `slow` = os 2 de desempenho;
  - `flaky` = os 2 intermitentes;
  - os 3 últimos não entram em pacote nenhum.
- Sem login não há bug nenhum.
- **Reprodução dos 3 só do sorteio:** um teste interno encontra e documenta no gabarito (`bugs/README.md`) uma seed fixa que sorteia cada um. Assim o Matheus consegue reproduzi-los antes de existir o admin.
- **Mudança de seed:** como o catálogo de bugs cresceu, as seeds usadas na Etapa 1 passam a sortear outro conjunto. É esperado (design geral: "mesma seed, mesma versão do catálogo") e fica escrito no guia de teste.

## 7. Documentação

- `docs/produto/04-catalogo.md`, **antes do código**: regras das seções 5.1 a 5.5, mensagens e critérios de aceite. Descreve só o comportamento correto.
- `docs/produto/90-guia-de-teste.md`:
  - o que cada usuário de tipo cobre agora;
  - promoções e relógio;
  - "sem login não há bugs";
  - a observação sobre seeds e versão do catálogo.
- **Swagger:** a tag "Catálogo", com exemplos e todos os status; o `openapi.json` é atualizado.

## 8. Critério de pronto

- O `qa_user`, e um visitante sem login, funcionam 100% conforme a documentação.
- Cada um dos 10 bugs:
  - é reproduzível, pelo usuário de tipo ou pela seed documentada;
  - tem teste interno ligado e desligado (inclusive com `BUGS_ENABLED=false`).
- O `check:bundle` está limpo, sem nenhum código ou sintoma dos novos bugs no site.
- O Swagger cobre as rotas novas, e o `openapi:check` passa.
- O `docker compose up` sobe do zero com o catálogo carregado.
- No navegador: busca, filtros, ordenação, rolagem infinita, detalhe, galeria, carrossel, avaliar e o painel de filtros no celular, sem erros de JavaScript.

## 9. Deixado para o construtor

- Esquema das tabelas (jogos, gêneros, plataformas, avaliações fixas e da sessão).
- Nomes, descrições e receitas visuais dos 40 jogos, respeitando as quantidades da seção 5.1.
- Desenho das capas e da galeria em SVG.
- Implementação da rolagem infinita, do carrossel e do controle deslizante, com componentes acessíveis (Radix/shadcn onde houver).
- Textos exatos, desde que escritos na documentação antes.
