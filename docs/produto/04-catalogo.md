# Catálogo

Esta página define o catálogo de jogos: a home, a listagem com busca, filtros e ordenação, o detalhe do jogo e as avaliações. O catálogo é **aberto**: dá para navegar sem login.

## Login e catálogo

- **Sem login:** você navega como visitante. As promoções aparecem sempre ativas, e as notas consideram só as avaliações fixas.
- **Com login:** valem o relógio de teste da sessão (para as promoções) e as suas avaliações (para as notas). Navegar no catálogo conta como atividade da sessão.
- Se a requisição trouxer um token ou cookie de sessão **vencido ou inválido**, a API responde **401** "Sessão expirada ou inválida.", como nas páginas com login. O site renova o token sozinho.

## Os jogos

São **40 jogos fictícios**, iguais em toda instalação. Cada jogo tem:

| Campo                    | Regra                                                                                                                                                                             |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gêneros                  | 1 ou 2 entre Ação, Aventura, RPG, Estratégia, Corrida, Esporte, Puzzle e Terror                                                                                                   |
| Plataformas              | 1 a 4 entre PC, Console, Portátil e Celular                                                                                                                                       |
| Classificação indicativa | Livre, 10, 12, 14, 16 ou 18                                                                                                                                                       |
| Preço de compra          | De R$ 19,90 a R$ 299,90                                                                                                                                                           |
| Preço de aluguel         | Por 3, 7 e 14 dias (informativo nesta etapa)                                                                                                                                      |
| Planos                   | Incluso no plano Básico, no Premium, ou em nenhum. Os planos dão **acesso** ao jogo na assinatura (veja [Assinatura](07-assinatura)). O Premium inclui tudo o que o Básico inclui |
| Nota                     | Média das avaliações, com uma casa decimal                                                                                                                                        |
| Outros                   | Data de lançamento, descrição, capa e galeria com 3 imagens                                                                                                                       |

### Promoções

- 8 jogos têm preço promocional, com uma duração de 1 a 7 dias.
- **Com login:** a promoção vale enquanto a hora do relógio de teste for **anterior** ao início da sessão mais a duração. No instante exato do fim, ela já acabou. Avançar o relógio encerra a promoção.
- **Sem login:** as promoções aparecem sempre ativas.
- O **preço vigente** é o promocional, enquanto a promoção vale, ou o normal. O filtro e a ordenação por preço usam o preço vigente.

## Listagem (`/jogos`)

`GET /api/games`, com os parâmetros abaixo (todos opcionais):

| Parâmetro    | Regra                                                                                                                                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `busca`      | Até 80 caracteres. Procura no nome ou na descrição (não num trecho que junta o fim do nome e o início da descrição), sem diferenciar maiúsculas nem acentos. Espaços seguidos contam como um. Só espaços = sem busca |
| `genero`     | Pode repetir (`genero=acao&genero=rpg`). Traz jogos com **qualquer um** dos gêneros marcados                                                                                                                         |
| `plataforma` | Uma plataforma; sem ela, todas                                                                                                                                                                                       |
| `plano`      | `basico` ou `premium`. Traz só os jogos inclusos no plano (o Premium inclui os do Básico). Sem ele, todos                                                                                                            |
| `preco_max`  | De 0 a 300. Traz jogos com preço vigente **menor ou igual** ao valor. Vazio = sem filtro                                                                                                                             |
| `ordem`      | `relevancia` (padrão), `menor_preco`, `maior_preco`, `nota`, `lancamento` ou `nome`                                                                                                                                  |
| `pagina`     | A partir de 1 (padrão 1)                                                                                                                                                                                             |
| `tamanho`    | De 1 a 48 (padrão 12)                                                                                                                                                                                                |

Os ids de gênero e plataforma vêm de `GET /api/genres` e `GET /api/platforms`.

### Ordenação

| Ordem                         | Critério                                                                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `relevancia`                  | Sem busca: os destaques primeiro. Com busca: jogos com a busca no nome antes dos que a têm só na descrição                      |
| `menor_preco` / `maior_preco` | Preço vigente, crescente ou decrescente                                                                                         |
| `nota`                        | Da maior para a menor, comparando a nota com uma casa decimal (a mesma que aparece na tela). Jogos sem avaliação vão para o fim |
| `lancamento`                  | Do mais novo para o mais antigo                                                                                                 |
| `nome`                        | De A a Z, sem diferenciar maiúsculas nem acentos                                                                                |

**Desempate:** em qualquer ordem, jogos empatados ficam por **nome, de A a Z**.

### Resposta e erros

- **200:** `{ "itens": [...], "pagina", "tamanho", "total", "total_paginas" }`.
  - `total` é o número de jogos que atendem aos filtros.
  - `total_paginas` = total ÷ tamanho, arredondado para cima.
- Uma página além da última → **200** com `itens` vazio.
- Parâmetro inválido (gênero ou plataforma inexistente, `preco_max` fora de 0 a 300, `tamanho` fora de 1 a 48, `pagina` menor que 1, `ordem` desconhecida, busca com mais de 80 caracteres, `plano` fora de `basico`/`premium` → "Plano inexistente.") → **422**, com o campo errado.
- Se a listagem não puder ser carregada, a resposta é **503** "Serviço indisponível.". Basta tentar de novo.

### Tela

- A busca é feita 300 ms depois que você para de digitar.
- Os filtros ficam na lateral:
  - **Gênero:** caixas de seleção;
  - **Plataforma:** lista suspensa, com "Todas";
  - **Preço até:** controle deslizante de R$ 0 a R$ 300, de 10 em 10, aplicado ao soltar;
  - **Plano:** o endereço aceita `/jogos?plano=basico` ou `plano=premium` (o link "Ver os jogos do plano" da assinatura), com o filtro marcado na tela;
  - **"Limpar filtros":** volta tudo ao padrão.
- A ordenação fica numa lista suspensa no topo.
- A busca, os filtros e a ordem ficam no endereço da página: recarregar ou compartilhar o link mantém tudo.
- "N jogos encontrados" mostra o total.
- **Rolagem infinita:** os jogos chegam de 12 em 12 ao rolar até o fim. Quando acabam, aparece "Fim da lista".
- Sem resultados, aparece "Nenhum jogo encontrado", com o botão "Limpar filtros".
- Se uma página não carregar, aparece uma mensagem de erro com "Tentar novamente". Os jogos já carregados continuam na tela, e a nova tentativa não duplica nenhum.
- Cada card mostra a capa, o nome, as estrelas e a nota, e o preço (em promoção, o preço original riscado ao lado). O card leva ao detalhe.
- **No celular**, os filtros ficam num painel lateral aberto pelo botão "Filtros".

## Detalhe do jogo (`/jogos/{slug}`)

`GET /api/games/{id}` aceita o id numérico ou o slug. Jogo inexistente → **404** "Jogo não encontrado.".

A tela mostra:

- **galeria:** a capa e 3 imagens, com miniaturas clicáveis e as setas "Imagem anterior" e "Próxima imagem";
- nome, gêneros, plataformas, classificação indicativa (num selo), data de lançamento e descrição;
- **preço:** em promoção, o promocional com o original riscado. **Com login**, aparece também "Promoção termina em N dias" (N arredondado para cima, no relógio da sessão). **Sem login**, aparece só o selo "Em promoção";
- os preços de aluguel por 3, 7 e 14 dias e "Incluso no plano Básico/Premium", quando houver, com link para [`/assinatura`](07-assinatura);
- os botões **"Comprar" e "Alugar" desativados**, com "Em breve";
- as avaliações.

- **Com login**, o detalhe traz também `na_lista_desejos` (se o jogo está na [lista de desejos](08-area-do-usuario)).

## Esconder jogos 18+

Com a preferência "Esconder jogos 18+" ligada no perfil ([Área do usuário](08-area-do-usuario)), `GET /api/games` (listagem e busca) e `GET /api/home` não mostram jogos com classificação "18" para a sessão. **O detalhe não é afetado**: o jogo continua abrindo pelo link.

## Avaliações

- Cada jogo vem com algumas **avaliações fixas**, que todos veem.
- **Listar:** `GET /api/games/{id}/reviews?pagina=&tamanho=` (padrão: 5 por página), da mais recente para a mais antiga. Na mesma data, as suas vêm antes das fixas.
  - Na tela, a lista aparece com um esqueleto de carregamento enquanto chega, e "Ver mais avaliações" carrega as próximas.
- **Avaliar:** `POST /api/games/{id}/reviews` com `{ "nota": 1 a 5, "comentario": "..." }`. Exige login.

| Situação                                                                                 | Resposta                             |
| ---------------------------------------------------------------------------------------- | ------------------------------------ |
| Nota inteira de 1 a 5 e comentário de 1 a 500 caracteres (sem contar espaços nas pontas) | **201** com a avaliação              |
| Já avaliou este jogo nesta sessão                                                        | **409** "Você já avaliou este jogo." |
| Nota ou comentário inválidos                                                             | **422**                              |
| Sem login                                                                                | **401**                              |
| Jogo inexistente                                                                         | **404**                              |

- Sua avaliação aparece com o seu nome e entra na nota média do jogo **só para a sua sessão**: outros testes não a veem.
- O **reset dos dados de teste** (`POST /api/test/reset`) apaga as avaliações da sessão.
- **Na tela:** a nota é escolhida em 5 estrelas ("1 estrela" a "5 estrelas") e o comentário tem um contador "N/500", que não conta os espaços das pontas (como o servidor). Sem login, aparece "Entre para avaliar", que leva ao login e volta para o jogo.

## Home (`/`)

`GET /api/home` devolve três listas:

- **Destaques:** 5 jogos num **carrossel**. Ele troca sozinho a cada 5 segundos, tem as setas "Destaque anterior" e "Próximo destaque" e um indicador por slide, e pausa enquanto o mouse está sobre ele ou o foco está dentro dele. O botão "Pausar os destaques" para a troca automática até "Retomar os destaques"; quem pede movimento reduzido no sistema (`prefers-reduced-motion`) vê o carrossel já parado.
- **Em promoção:** os jogos em promoção agora (no relógio da sessão; sem login, os 8), do menor para o maior preço.
- **Mais bem avaliados:** os 6 com maior nota, com desempate por nome.

A home tem também o link "Ver todos os jogos".

## Critérios de aceite

- **Dado** um visitante sem login, **quando** abre `/jogos`, **então** vê 12 jogos, "40 jogos encontrados" e os destaques primeiro.
- **Dado** `GET /api/games?plano=basico`, **quando** envio, **então** recebo só os 10 jogos do Básico; com `plano=premium`, os 20 do Premium; `plano=gold` dá 422.
- **Dado** a busca "acao", **quando** é feita, **então** traz os mesmos jogos que "Ação".
- **Dado** os gêneros Ação e RPG marcados, **quando** a lista atualiza, **então** traz jogos de qualquer um dos dois, sem repetir.
- **Dado** `preco_max=100`, **quando** a lista atualiza, **então** inclui os jogos de exatamente R$ 100,00.
- **Dado** a ordem por nota, **quando** dois jogos têm a mesma nota, **então** aparecem por nome, de A a Z.
- **Dado** que rolei até o último jogo, **quando** a lista acaba, **então** aparece "Fim da lista".
- **Dado** um jogo em promoção de 3 dias e o login feito, **quando** avanço o relógio 3 dias, **então** o jogo volta ao preço normal.
- **Dado** o login feito, **quando** avalio um jogo, **então** a avaliação aparece no topo da lista e a nota média muda só para a minha sessão.
- **Dado** que já avaliei o jogo, **quando** tento avaliar de novo, **então** recebo 409 "Você já avaliou este jogo.".
- **Dado** um token vencido, **quando** abro o catálogo, **então** o site renova o token sozinho e continua logado.
