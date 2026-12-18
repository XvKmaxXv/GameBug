# Bugs S.A. — Contratação de QA e requisitos do GameBug

Versão de 18/12/2026.

## Carta de contratação

Bem-vindo(a) à Bugs S.A. Você foi contratado(a) como analista de QA para validar o **GameBug**, nossa nova loja de jogos digitais, antes da entrada em produção.

O time de desenvolvimento declarou o site pronto. A diretoria só autoriza o lançamento com um parecer de QA que diga, com evidência, se o GameBug cumpre os requisitos deste documento. Esse parecer é seu.

O GameBug vende, aluga e oferece por assinatura um catálogo de 40 jogos. O cliente navega no catálogo, compra com cartão ou Pix, aluga por 3, 7 ou 14 dias, assina um plano mensal e acompanha tudo na sua área, com avisos em tempo real. Nesta fase os pagamentos são simulados: nenhum dinheiro nem cartão de verdade passa pelo site.

Sua missão tem três partes:

1. **Analisar** os requisitos abaixo e apontar o que estiver ambíguo, incompleto ou contraditório.
2. **Validar** cada requisito no ambiente de homologação, com casos de teste manuais e automatizados.
3. **Reportar** todo defeito encontrado e entregar o parecer final: o GameBug pode ou não ir para produção.

Os requisitos foram escritos pelo time de produto e são o contrato: se o site faz diferente do que está escrito aqui, é defeito. Não temos nenhum teste nem caso de teste hoje; você começa do zero.

## Escopo e ambiente

Está no escopo tudo o que o cliente usa, pela tela e pela API pública: as 8 áreas de requisitos abaixo (RF-AUT a RF-NOT), mais os requisitos gerais e os não funcionais. Fica fora o painel administrativo interno, os testes de carga e o teste de invasão.

Você valida em homologação, que roda no seu computador com Docker. Nada do que você fizer lá afeta clientes.

| O quê                                               | Endereço                                 |
| --------------------------------------------------- | ---------------------------------------- |
| Site                                                | `http://127.0.0.1:8180`                  |
| Documentação do produto (detalhe de cada requisito) | `http://127.0.0.1:8180/docs`             |
| Contrato da API (Swagger)                           | `http://127.0.0.1:8180/api/docs`         |
| Contrato em JSON                                    | `http://127.0.0.1:8180/api/openapi.json` |
| Caixa de e-mail simulada                            | `http://127.0.0.1:8180/inbox`            |

O acesso ao site é por usuários de homologação, todos com a senha `gamebug123` (lista no Anexo). O ambiente também oferece ferramentas para montar cenários sem esperar, como adiantar o relógio e voltar os dados ao estado inicial; elas não são requisitos do produto e não precisam ser validadas, só usadas.

## Como usar este documento

Cada requisito tem três partes:

- **ID**, para ligar o requisito aos seus casos de teste e defeitos (ex.: RF-CMP-07);
- **O que esperar**: o comportamento correto, com as mensagens, os valores e os status HTTP exatos;
- **Onde conferir**: a tela do site, a rota da API e a página da documentação onde o requisito pode ser validado.

Se o site fizer diferente do que está em “O que esperar”, é defeito.

### Fontes para conferir

| Fonte                   | Onde                                                             | O que ela responde                                                         |
| ----------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Este documento          | Seções de requisitos abaixo                                      | O que o site precisa fazer                                                 |
| Documentação do produto | `http://127.0.0.1:8180/docs`, uma página por área                | A regra completa, com exemplos e critérios de aceite (Dado, quando, então) |
| Contrato da API         | `http://127.0.0.1:8180/api/docs` (Swagger) e `/api/openapi.json` | Rotas, campos, tipos e status esperados de cada resposta                   |
| Conta de referência     | Login `qa_user` no site e na API                                 | O comportamento correto na prática, para comparar com as outras contas     |
| Caixa de e-mail         | `http://127.0.0.1:8180/inbox`                                    | Os e-mails que o site enviou                                               |
| Minha sessão            | `http://127.0.0.1:8180/minha-sessao` e `GET /api/auth/me`        | A hora do relógio da sessão e os dados do usuário logado                   |

### O que você produz

- Casos de teste, cada um ligado a um ou mais IDs deste documento.
- Um relatório por defeito, no modelo da seção seguinte.
- No fim, o parecer: o GameBug pode ou não ir para produção, pelo critério da seção seguinte.

## Regras do trabalho

### Como decidir se é defeito

- A ordem de autoridade é: este documento, depois a documentação do produto (`/docs`), depois o contrato da API (`/api/docs`).
- A conta `qa_user` é a referência: o time garante que ela se comporta conforme os requisitos. As demais contas de homologação usam o mesmo site e podem expor defeitos. Valide cada requisito com o `qa_user` e com as outras contas da área (lista no Anexo).
- Mensagens são comparadas ao pé da letra, com acento e ponto final. Datas de regra seguem o horário de Brasília (UTC−3). Valores em reais têm centavos exatos.
- Requisito ambíguo, ou que contradiz a documentação, não é defeito do site: registre como dúvida para o time de produto, com o ID.

### Severidade

| Severidade | Quando                                                                                               | Exemplo                                                |
| ---------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Crítica    | Perda de dinheiro, acesso indevido, dados de um cliente vistos por outro, fluxo principal impossível | Cobrança em dobro; jogo liberado sem pagamento         |
| Alta       | Regra de negócio errada com contorno difícil                                                         | Desconto calculado errado; aluguel vence no dia errado |
| Média      | Regra errada com contorno fácil, ou mensagem/status HTTP incorreto                                   | Status 200 onde o contrato diz 201                     |
| Baixa      | Visual, texto, acessibilidade sem bloqueio                                                           | Botão desalinhado no celular                           |

### Modelo de relatório de defeito

```markdown
Título: [Área] O que acontece de errado, em uma frase
Requisito: RF-XXX-00
Severidade: Crítica | Alta | Média | Baixa
Conta usada: checkout_bug_user (e o resultado com o qa_user)
Pré-condição: estado inicial da sessão, relógio, dados
Passos: 1. ... 2. ... 3. ...
Resultado esperado: o que o requisito diz
Resultado obtido: o que aconteceu
Evidência: print, vídeo ou requisição e resposta da API
Reprodução: sempre | intermitente (N de M tentativas)
```

### Critério para ir para produção

O parecer recomenda **ir para produção** só se:

1. todos os requisitos deste documento foram testados;
2. nenhum defeito crítico ou alto continua aberto;
3. os defeitos médios abertos têm contorno documentado e a concordância do time de produto.

Se algum item falhar, o parecer é **não ir**, com a lista do que impede.

## Requisitos gerais (RG)

Valem para todas as áreas.

| ID    | O que esperar                                                                                                                                               | Onde conferir                                                                                         |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| RG-01 | Site e API em português do Brasil, inclusive as mensagens de erro.                                                                                          | Todas as telas; o campo `detail` das respostas de erro                                                |
| RG-02 | Todo erro da API em Problem Details (RFC 9457): `Content-Type: application/problem+json`, com `type`, `title`, `status` e `detail`.                         | Qualquer resposta 4xx ou 5xx da API; esquemas de erro no `/api/docs`                                  |
| RG-03 | Dado inválido responde 422 com a lista `errors`, cada item com `campo` e `mensagem`.                                                                        | Qualquer `POST`, `PUT` ou `PATCH` com corpo inválido; `esquema de erro 422 no /api/docs`              |
| RG-04 | Rota que exige login, sem sessão válida: 401 “Sessão expirada ou inválida.”.                                                                                | Qualquer rota com cadeado no `/api/docs`, chamada sem token                                           |
| RG-05 | Uma sessão nunca vê nem altera dados de outra: pedidos, carrinho, biblioteca, aluguéis, assinatura, perfil e notificações. Id de outra sessão responde 404. | Dois logins ao mesmo tempo; `GET /api/orders/{id}` e `GET /api/rentals/{id}` com o id da outra sessão |
| RG-06 | Datas de regra seguem o horário de Brasília (UTC−3, sem horário de verão) e o relógio da sessão, nunca o fuso do navegador.                                 | Navegador com outro fuso; `GET /api/test/clock`; `/docs/06-aluguel`                                   |
| RG-07 | Dinheiro na tela como `R$ 1.234,56`; na API, em reais com 2 casas decimais.                                                                                 | Catálogo, carrinho, pedidos; campos de valor nas respostas                                            |
| RG-08 | Toda rota pública está no Swagger, e a resposta real bate com o esquema (campos, tipos e status).                                                           | `/api/docs` e `/api/openapi.json` comparados às respostas                                             |
| RG-09 | O rodapé de todas as páginas e a tela de login mostram “Ambiente de treino para QA: jogos, pagamentos e dados fictícios. Não use dados reais.”.             | Rodapé de qualquer página; `/login`                                                                   |
| RG-10 | Visitante navega no catálogo sem login; as demais áreas levam ao login e, depois de entrar, voltam à página pedida.                                         | Abrir `/carrinho`, `/biblioteca` ou `/perfil` sem login                                               |

## Autenticação e sessão (RF-AUT)

Detalhe completo em `/docs/01-autenticacao`.

| ID        | O que esperar                                                                                                                                                                                                  | Onde conferir                                                                                    |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| RF-AUT-01 | Login por nome de usuário (exato: `QA_USER` ou `qa_user` com espaços não entram) ou por e-mail (sem diferenciar maiúsculas e sem espaços nas pontas). O campo se chama “Usuário ou e-mail”; com `@`, é e-mail. | `/login`; `POST /api/auth/login`                                                                 |
| RF-AUT-02 | Login certo: 200 com `access_token`, `token_type: "Bearer"` e `expira_em`, e os cookies `gb_access` e `gb_refresh`.                                                                                            | `POST /api/auth/login`; DevTools > Application > Cookies                                         |
| RF-AUT-03 | Usuário inexistente ou senha errada: sempre 401 “Usuário ou senha inválidos.”, sem dizer qual dos dois falhou.                                                                                                 | `/login`; `POST /api/auth/login`                                                                 |
| RF-AUT-04 | Conta do cadastro não confirmada, com a senha certa: 403 “Confirme seu e-mail antes de entrar.”.                                                                                                               | `/login` logo depois de `/cadastro`                                                              |
| RF-AUT-05 | Cookies `HttpOnly` e `SameSite=Strict`; o `gb_refresh` só vai para `/api/auth`.                                                                                                                                | DevTools > Application > Cookies (colunas HttpOnly, SameSite, Path)                              |
| RF-AUT-06 | Token de acesso vale 15 minutos. Vencido, adulterado ou de sessão encerrada: 401 “Sessão expirada ou inválida.”. Com cabeçalho `Authorization` e cookie juntos, vale o cabeçalho.                              | `GET /api/auth/me`; relógio avançado 16 min com `afeta_login` (Anexo)                            |
| RF-AUT-07 | A renovação devolve 200 com um token de acesso novo e troca o token de renovação; o usado deixa de valer.                                                                                                      | `POST /api/auth/refresh`; cookie `gb_refresh` antes e depois                                     |
| RF-AUT-08 | Token de renovação já trocado ainda vale por 10 segundos; reaproveitado depois disso, encerra a sessão inteira (401 em tudo).                                                                                  | `POST /api/auth/refresh` duas vezes com o mesmo cookie, com intervalo de menos e de mais de 10 s |
| RF-AUT-09 | Sem requisição autenticada por 30 minutos, a sessão é encerrada (401). A renovação não conta como atividade.                                                                                                   | Relógio avançado 31 min com `afeta_login`; depois `GET /api/auth/me`                             |
| RF-AUT-10 | A sessão dura no máximo 2 horas desde o login, mesmo com uso contínuo (401 depois disso).                                                                                                                      | Relógio avançado 2 h com `afeta_login`; campo `sessao.expira_em` de `GET /api/auth/me`           |
| RF-AUT-11 | Logout responde 204 (também sem login) e encerra a sessão no servidor: os dois tokens antigos dão 401 na hora.                                                                                                 | Menu da conta > “Sair”; `POST /api/auth/logout` e depois o token guardado                        |
| RF-AUT-12 | Token vencido durante o uso é renovado sem o usuário perceber e a ação acontece. Sem renovação possível, o site vai ao login com “Sua sessão expirou. Entre novamente.”, anunciado ao leitor de tela.          | Qualquer tela logada, depois de avançar o relógio do login; aba Network                          |
| RF-AUT-13 | `GET /api/auth/me` devolve `usuario` (`login`, `nome`, `tipo`, `nome_exibicao`, `tem_avatar`) e `sessao` (`id`, `inicio`, `expira_em`, `agora`, `seed`).                                                       | `GET /api/auth/me`; `/minha-sessao`                                                              |
| RF-AUT-14 | Cabeçalho com Início, Jogos, Biblioteca (só logado), Assinatura e Documentação. Logado, “Menu da conta” com Perfil, Pedidos, Lista de desejos, Minha sessão e Sair; sem login, “Entrar”.                       | Cabeçalho, logado e deslogado, no desktop e no celular                                           |
| RF-AUT-15 | Depois de entrar, o site volta à página pedida, nunca a um endereço de fora do site.                                                                                                                           | Abrir `/pedidos` sem login e entrar; `/login?volta=https://exemplo.com`                          |

## Cadastro, recuperação de senha e caixa de e-mail (RF-CAD)

Detalhe em `/docs/02-cadastro-e-recuperacao` e `/docs/03-caixa-de-email`.

| ID        | O que esperar                                                                                                                                                                                                | Onde conferir                                                                  |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| RF-CAD-01 | Nome de 2 a 60 caracteres; e-mail válido até 254; senha de 8 a 64 com pelo menos uma letra e um número; na tela, confirmação igual à senha. Erro: 422 com o campo, mostrado junto dele.                      | `/cadastro`; `POST /api/auth/register`                                         |
| RF-CAD-02 | E-mail guardado e comparado em minúsculas, sem espaços nas pontas: `Ana@Exemplo.test` = `ana@exemplo.test`.                                                                                                  | `POST /api/auth/register` e `/login` com o e-mail em maiúsculas                |
| RF-CAD-03 | Cadastro válido: 201 `{ email, status: "pendente" }`. E-mail já cadastrado (com ou sem maiúsculas): 409 “Este e-mail já está cadastrado.”.                                                                   | `POST /api/auth/register`; `/cadastro`                                         |
| RF-CAD-04 | Chega “Confirme seu cadastro no GameBug”, com código de 6 dígitos e link, válidos por 24 horas.                                                                                                              | `/inbox`; `GET /api/inbox?to={email}`                                          |
| RF-CAD-05 | Código ou link certos: 200 `{ email, status: "ativa" }`. Errado, vencido, usado ou substituído: 422 “Código inválido ou expirado.”.                                                                          | `/confirmar`; `POST /api/auth/confirm`; relógio da conta avançado 24 h (Anexo) |
| RF-CAD-06 | Confirmar não faz login: a tela vai ao login com “Conta confirmada. Entre com seu e-mail e senha.”.                                                                                                          | `/confirmar` e o link do e-mail                                                |
| RF-CAD-07 | “Reenviar código”: 202, chega “Seu novo código de confirmação” e o código anterior passa a dar 422.                                                                                                          | `/confirmar`; `POST /api/auth/confirm/resend`; `/inbox`                        |
| RF-CAD-08 | “Esqueci minha senha”: sempre 202 “Se o e-mail estiver cadastrado, enviaremos as instruções.”. Só conta ativa recebe “Redefinição de senha” (código e link de 15 minutos); e-mail sem conta não recebe nada. | `/esqueci-senha`; `POST /api/auth/password/forgot`; `/inbox`                   |
| RF-CAD-09 | Pedir a recuperação de novo invalida o código anterior (422).                                                                                                                                                | `POST /api/auth/password/forgot` duas vezes; `/inbox`                          |
| RF-CAD-10 | Redefinir com código ou link válido: 200, senha antiga deixa de valer, todas as sessões da conta dão 401 e chega “Sua senha foi alterada”. Código inválido ou com mais de 15 min: 422.                       | `/redefinir-senha`; `POST /api/auth/password/reset`; `/inbox`                  |
| RF-CAD-11 | Contas pendentes há mais de 7 dias são apagadas.                                                                                                                                                             | `/docs/02-cadastro-e-recuperacao` (não acelera com o relógio de teste)         |
| RF-CAD-12 | A caixa lista as mensagens do destinatário da mais nova para a mais antiga, sem diferenciar maiúsculas; abrir marca como lida; links clicáveis. Destinatário inválido: 422; mensagem inexistente: 404.       | `/inbox`; `GET /api/inbox?to=`, `GET /api/inbox/{id}`                          |
| RF-CAD-13 | Cada mensagem traz `id`, `para`, `assunto`, `corpo_texto`, `corpo_html`, `links`, `codigo` (quando houver), `enviado_em` e `lido`.                                                                           | `GET /api/inbox/{id}`; `/docs/03-caixa-de-email`                               |
| RF-CAD-14 | Mensagens da caixa são apagadas depois de 7 dias.                                                                                                                                                            | `/docs/03-caixa-de-email`                                                      |

## Catálogo (RF-CAT)

Detalhe em `/docs/04-catalogo`.

| ID        | O que esperar                                                                                                                                                                                                                                                                                  | Onde conferir                                                                       |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| RF-CAT-01 | 40 jogos, cada um com 1 ou 2 gêneros, 1 a 4 plataformas, classificação (Livre, 10, 12, 14, 16 ou 18), preço de R$ 19,90 a R$ 299,90, aluguel por 3, 7 e 14 dias, plano, nota com uma casa, lançamento, descrição, capa e 3 imagens.                                                            | `/jogos`; `GET /api/games?tamanho=48` (campo `total`)                               |
| RF-CAT-02 | O catálogo abre sem login. Logado, promoções seguem o relógio da sessão e as notas incluem as avaliações da sessão.                                                                                                                                                                            | `/jogos` deslogado e logado                                                         |
| RF-CAT-03 | 8 jogos em promoção de 1 a 7 dias. Logado, a promoção acaba no instante exato do fim e o jogo volta ao preço normal; deslogado, aparece sempre ativa. Filtro e ordem por preço usam o preço vigente.                                                                                           | Home, seção “Em promoção”; detalhe do jogo; relógio avançado (Anexo)                |
| RF-CAT-04 | Busca no nome ou na descrição, sem diferenciar maiúsculas nem acentos (“acao” traz o mesmo que “Ação”); até 80 caracteres; espaços seguidos contam como um; só espaços = sem busca.                                                                                                            | Campo de busca de `/jogos`; `GET /api/games?busca=`                                 |
| RF-CAT-05 | Gênero aceita vários e traz qualquer um deles, sem repetir. Plataforma é uma só. `plano=basico` traz 10 jogos e `plano=premium`, 20.                                                                                                                                                           | Filtros de `/jogos`; `GET /api/games?genero=acao&genero=rpg`, `?plano=`             |
| RF-CAT-06 | “Preço até” inclui o valor exato: `preco_max=100` traz os jogos de R$ 100,00.                                                                                                                                                                                                                  | Controle “Preço até”; `GET /api/games?preco_max=100`                                |
| RF-CAT-07 | Ordens: relevância (padrão: sem busca, destaques primeiro; com busca, nome antes de descrição), menor e maior preço, nota (sem avaliação no fim), lançamento (mais novo primeiro), nome (A a Z, ignorando acento). Empate sempre por nome, A a Z.                                              | Lista de ordenação de `/jogos`; `GET /api/games?ordem=`                             |
| RF-CAT-08 | 12 por página (tamanho de 1 a 48), com `total` e `total_paginas` (total ÷ tamanho, para cima). Página além da última: 200 com `itens` vazio.                                                                                                                                                   | `GET /api/games?pagina=&tamanho=`                                                   |
| RF-CAT-09 | Parâmetro inválido (gênero ou plataforma inexistente, preço fora de 0 a 300, tamanho fora de 1 a 48, página menor que 1, ordem desconhecida, busca acima de 80, plano inválido): 422 com o campo; plano inválido diz “Plano inexistente.”.                                                     | `GET /api/games` com cada valor inválido                                            |
| RF-CAT-10 | Busca dispara 300 ms depois de parar de digitar; filtros, busca e ordem ficam no endereço (recarregar mantém); “N jogos encontrados” mostra o total; “Limpar filtros” volta ao padrão; no celular, filtros no botão “Filtros”.                                                                 | `/jogos`, barra de endereço, aba Network                                            |
| RF-CAT-11 | Rolagem infinita de 12 em 12 e “Fim da lista” no final. Sem resultado: “Nenhum jogo encontrado” com “Limpar filtros”. Falha: erro com “Tentar novamente”, sem perder nem duplicar jogos já carregados.                                                                                         | Rolar `/jogos` até o fim; DevTools > Network offline                                |
| RF-CAT-12 | Detalhe com galeria (setas “Imagem anterior” e “Próxima imagem”, miniaturas), dados do jogo, preço (promoção com o original riscado; logado, “Promoção termina em N dias”; deslogado, selo “Em promoção”), preços de aluguel e “Incluso no plano...”. Inexistente: 404 “Jogo não encontrado.”. | `/jogos/{slug}`; `GET /api/games/{id ou slug}`                                      |
| RF-CAT-13 | Com “Esconder jogos 18+” ligado, listagem, busca e home não mostram jogos 18; o detalhe continua abrindo pelo link.                                                                                                                                                                            | `/perfil` > Preferências; `/jogos`; `/`                                             |
| RF-CAT-14 | Avaliações 5 por página, da mais recente para a mais antiga (na mesma data, as da sessão antes das fixas), com “Ver mais avaliações”.                                                                                                                                                          | Detalhe do jogo; `GET /api/games/{id}/reviews`                                      |
| RF-CAT-15 | Avaliar exige login, nota inteira de 1 a 5 e comentário de 1 a 500 (sem contar espaços das pontas, contador “N/500”): 201, aparece no topo e muda a média só na sessão. De novo: 409 “Você já avaliou este jogo.”. Sem login: “Entre para avaliar”.                                            | Detalhe do jogo; `POST /api/games/{id}/reviews`; outra sessão para conferir a média |
| RF-CAT-16 | Home: 5 destaques no carrossel (troca a cada 5 s, setas, pausa com mouse ou foco, “Pausar os destaques”, parado com movimento reduzido), promoções do menor para o maior preço e os 6 mais bem avaliados.                                                                                      | `/`; `GET /api/home`                                                                |

## Carrinho, cupons, checkout e pedidos (RF-CMP)

Detalhe em `/docs/05-carrinho-e-compra`. Tudo exige login.

| ID        | O que esperar                                                                                                                                                                                                                                                                                                   | Onde conferir                                                                            |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| RF-CMP-01 | Conta de homologação começa com Torres de Cristal e Arena de Gelo comprados e os pedidos pagos GB-0001 a GB-0003; conta nova começa vazia (“Você ainda não tem jogos”).                                                                                                                                         | `/biblioteca`; `/pedidos`; `GET /api/library`, `GET /api/orders`                         |
| RF-CMP-02 | Cada jogo entra uma vez, como compra ou aluguel; máximo 10 itens. Repetido: 409 “Este jogo já está no carrinho.”; já comprado: 409 “Você já tem este jogo.”; 11º item: 409 “O carrinho aceita no máximo 10 jogos.”.                                                                                             | Detalhe do jogo; `POST /api/cart/items`                                                  |
| RF-CMP-03 | Preço do item é o vigente no relógio da sessão (em promoção, o original riscado). Totais: `subtotal`, `desconto_cupom` e `total`.                                                                                                                                                                               | `/carrinho`; `GET /api/cart`                                                             |
| RF-CMP-04 | Ícone do carrinho mostra a quantidade e muda na hora ao adicionar ou remover. Vazio: “Seu carrinho está vazio” com link para `/jogos`.                                                                                                                                                                          | Cabeçalho; `/carrinho`                                                                   |
| RF-CMP-05 | “Comprar” adiciona com “Adicionado ao carrinho” e “Ver carrinho”; vira “No carrinho” ou “Na sua biblioteca” (desativado); sem login, leva ao login e volta ao jogo.                                                                                                                                             | `/jogos/{slug}`                                                                          |
| RF-CMP-06 | `BEMVINDO10`: 10%. `MENOS20`: R$ 20,00 com base a partir de R$ 100,00 (abaixo: 422 “Este cupom vale para compras a partir de R$ 100,00.”). `VERAO2025`: 422 “Este cupom expirou.”. Inexistente: 422 “Cupom inválido.”. Código sem diferenciar maiúsculas e sem espaços nas pontas. Um cupom por carrinho.       | Campo “Cupom” do `/carrinho`; `POST /api/cart/coupon`                                    |
| RF-CMP-07 | A base do cupom só soma compras sem promoção (R$ 100,00 sem promoção + 1 em promoção com `BEMVINDO10` = R$ 10,00 de desconto). Só promoção: 422 “Este cupom não vale para jogos em promoção.”; só aluguel: 422 “Este cupom não vale para aluguéis.”. Percentual arredondado ao centavo, nunca maior que a base. | `/carrinho`; `POST /api/cart/coupon`                                                     |
| RF-CMP-08 | Quando o cupom deixa de valer (item removido, promoção que começa), ele sai e o motivo vem uma vez em `aviso_cupom`. Cupom recusado mantém o anterior. Cupom com carrinho vazio: 409 “Seu carrinho está vazio.”.                                                                                                | `/carrinho`; campo `aviso_cupom` de `GET /api/cart` e `DELETE /api/cart/items/{jogo_id}` |
| RF-CMP-09 | `UMAVEZ` (15%) só é consumido quando o pedido fica pago; recusado ou Pix expirado não consomem. Já usado: 409 “Você já usou este cupom.”.                                                                                                                                                                       | `POST /api/cart/coupon` antes e depois de um pedido pago e de um recusado                |
| RF-CMP-10 | Checkout só abre com carrinho não vazio (senão volta ao carrinho) e mostra “Ambiente de treino: use só dados fictícios.”.                                                                                                                                                                                       | `/checkout`                                                                              |
| RF-CMP-11 | Nome completo de 3 a 100 com duas palavras ou mais; CPF `000.000.000-00` com dígitos verificadores válidos (todos iguais é inválido); e-mail válido. Erro: 422 com o campo.                                                                                                                                     | `/checkout`; `POST /api/checkout`                                                        |
| RF-CMP-12 | Cartão de 16 dígitos válido por Luhn, nome de 3 a 50, validade `MM/AA` até o último dia do mês no relógio da sessão (vencido: 422 “Cartão vencido.” em `pagamento.validade`), CVV de 3 dígitos.                                                                                                                 | `/checkout`; `POST /api/checkout`                                                        |
| RF-CMP-13 | Parcelas de 1x a 6x sem juros, só as de pelo menos R$ 10,00 (R$ 25,00: só 1x e 2x); centavos que sobram na primeira (R$ 100,00 em 3x = 33,34 + 33,33 + 33,33).                                                                                                                                                  | Lista “Parcelas” do `/checkout`; detalhe do pedido                                       |
| RF-CMP-14 | Erros ao lado do campo, anunciados ao leitor de tela; o primeiro campo com erro recebe o foco. “Pagar” desativado com “Processando...” durante o envio.                                                                                                                                                         | `/checkout` com campos vazios                                                            |
| RF-CMP-15 | Total calculado diferente do mostrado (promoção venceu): 409 “Os preços mudaram. Confira o novo total.”, nenhum pedido criado, resumo atualizado.                                                                                                                                                               | `/checkout` aberto, relógio avançado, “Pagar”; `/pedidos`                                |
| RF-CMP-16 | Cartão aprovado: pedido `pago`, carrinho vazio, compras na biblioteca, aluguéis criados, tela em `/pedidos/{id}` com “Compra concluída”. Recusado: 402 “Pagamento recusado pelo emissor.” ou “Saldo insuficiente.”, pedido `recusado` no histórico, carrinho igual.                                             | Cartões do Anexo; `/pedidos`; `/carrinho`; `/biblioteca`                                 |
| RF-CMP-17 | Sem `Idempotency-Key`: 422. Mesma chave de novo: 200 com o mesmo pedido, sem segunda cobrança. Token vencido no meio do pagamento: renova e conclui uma vez só.                                                                                                                                                 | `POST /api/checkout` repetido; `/pedidos`                                                |
| RF-CMP-18 | Pix: pedido `aguardando_pagamento`, carrinho vazio, código copia e cola com “Copiar”, prazo de 30 minutos. “Simular pagamento”: `pago`. Após 30 min: `expirado` e 409 “Este Pix expirou.”. Pedido de cartão: 409 “Este pedido não é Pix.”.                                                                      | `/pedidos/{id}`; `POST /api/orders/{id}/pix/confirm`; relógio avançado 31 min            |
| RF-CMP-19 | Jogo num Pix aguardando não entra em outro carrinho: 409 “Este jogo está num pedido aguardando pagamento.”. Dois Pix com `UMAVEZ`: o primeiro confirmado fica pago; o segundo dá 409 “Você já usou este cupom.” e continua aguardando.                                                                          | `POST /api/cart/items`; `POST /api/orders/{id}/pix/confirm`                              |
| RF-CMP-20 | Lista de pedidos do mais novo para o mais antigo (número, data, itens, total, status). Detalhe com itens, preço pago e original, cupom, total, pagamento (cartão com 4 últimos dígitos e parcelas, ou Pix) e status. Outra sessão: 404 “Pedido não encontrado.”.                                                | `/pedidos`, `/pedidos/{id}`; `GET /api/orders`                                           |
| RF-CMP-21 | Número sequencial na sessão: o primeiro pedido novo da conta de homologação é GB-0004; pedido recusado também consome número.                                                                                                                                                                                   | `/pedidos`                                                                               |
| RF-CMP-22 | Pedido pago tira os jogos comprados da lista de desejos; aluguel, recusa, Pix aguardando ou expirado não tiram.                                                                                                                                                                                                 | `/lista-de-desejos` antes e depois do pagamento                                          |
| RF-CMP-23 | O e-mail digitado no checkout recebe “Pague seu Pix: pedido GB-XXXX” (Pix criado) e “Pedido GB-XXXX confirmado” (pago, com os aluguéis e suas datas).                                                                                                                                                           | `/inbox` com o e-mail do checkout                                                        |

## Aluguel (RF-ALU)

Detalhe em `/docs/06-aluguel`. Tudo exige login e segue o horário de Brasília do relógio da sessão; o fuso do navegador nunca muda o resultado.

| ID        | O que esperar                                                                                                                                                                                                                                                                | Onde conferir                                                                    |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| RF-ALU-01 | Períodos de 3, 7 ou 14 dias pelo preço de aluguel do período, sem promoção e sem cupom. Outro valor: 422 “Escolha 3, 7 ou 14 dias.” no campo `dias`.                                                                                                                         | Painel “Alugar” em `/jogos/{slug}`; `POST /api/cart/items` com `tipo: "aluguel"` |
| RF-ALU-02 | Início de hoje até hoje + 30. Antes: 422 “A data de início não pode ser no passado.”; depois: 422 “Escolha um início em até 30 dias.”; formato errado: 422 “Data inválida.” (campo `inicio`).                                                                                | Painel “Alugar”; `POST /api/cart/items`                                          |
| RF-ALU-03 | N dias com início em D cobre de D a D + N − 1 e vence às 00:00 de D + N. Exemplos: 05/12, 3 dias: vence 00:00 de 08/12; 30/12, 3 dias: 00:00 de 02/01; 29/01, 3 dias: 00:00 de 01/02.                                                                                        | Texto “Vence em DD/MM/AAAA às 00:00” do painel; `vence_em` em `GET /api/rentals` |
| RF-ALU-04 | O acesso começa às 00:00 do início ou no pagamento, o que vier depois. Pix confirmado depois do início não muda o vencimento.                                                                                                                                                | `GET /api/rentals/{id}`; “Jogar”                                                 |
| RF-ALU-05 | Status `agendado` (antes das 00:00 do início), `ativo`, `expirado` (a partir das 00:00 do vencimento em ponto) e `encerrado` (jogo comprado). `dias_restantes`: dias de calendário incluindo hoje, 1 no último dia, 0 fora do ativo.                                         | Aba “Alugados”; `GET /api/rentals`; relógio avançado até a virada do dia         |
| RF-ALU-06 | O painel exige o período (“Escolha o período.”), vem com o início em hoje, tem calendário com dias fora da janela desativados, “Mês anterior” e “Próximo mês”, uso por teclado (setas, Enter, Esc) e anúncio ao leitor de tela.                                              | Painel “Alugar” com teclado e leitor de tela                                     |
| RF-ALU-07 | “Alugar” desativado para jogo comprado ou no carrinho como compra (“Este jogo está no carrinho para compra.”); “No carrinho” se já está como aluguel; modo renovação com “Alugado até DD/MM/AAAA” se ativo ou agendado; painel normal se expirado; sem login, leva ao login. | `/jogos/torres-de-cristal`, `/jogos/noite-sem-lua`, `/jogos/reino-de-quartzo`    |
| RF-ALU-08 | Jogo comprado: 409 “Você já tem este jogo.”. Ativo ou agendado: 409 “Você já aluga este jogo. Use a renovação.”. No plano da assinatura (teste, ativa, cancelada): 409 “Este jogo está incluso na sua assinatura.”.                                                          | `POST /api/cart/items`                                                           |
| RF-ALU-09 | No carrinho: “Aluguel”, período e “de DD/MM/AAAA a DD/MM/AAAA”, com troca de período e início e total atualizado. Trocar período de compra: 409 “Só aluguéis têm período.”.                                                                                                  | `/carrinho`; `PATCH /api/cart/items/{jogo_id}`                                   |
| RF-ALU-10 | Início que passou antes de pagar: 409 “A data de início de um aluguel já passou. Escolha outra.”, sem pedido. Carrinho misto: um pedido só, compra em “Comprados” e aluguel em “Alugados”.                                                                                   | `/checkout` depois de avançar o relógio; `/pedidos`; `/biblioteca`               |
| RF-ALU-11 | O aluguel só aparece depois do pagamento; Pix aguardando ou expirado não cria aluguel. Pedido mostra “Aluguel — 7 dias, de DD/MM/AAAA a DD/MM/AAAA”.                                                                                                                         | Aba “Alugados”; `/pedidos/{id}`                                                  |
| RF-ALU-12 | Renovação (só ativo ou agendado) escolhe só o período e soma a partir do vencimento atual (vence 08/12, +7 = vence 15/12), estendendo o mesmo aluguel, com o histórico de pedidos.                                                                                           | “Renovar” na biblioteca; `POST /api/rentals/{id}/renew`; `GET /api/rentals/{id}` |
| RF-ALU-13 | Renovação que leva o último dia além de hoje + 60: 409 “A renovação passaria do limite de 60 dias.” (ao renovar, ao trocar o período e no checkout).                                                                                                                         | `POST /api/rentals/{id}/renew` repetido; `/carrinho`                             |
| RF-ALU-14 | Aluguel expirado não renova: 409 “Este aluguel expirou. Alugue de novo.” (também no checkout e no Pix); o botão vira “Alugar de novo”.                                                                                                                                       | Reino de Quartzo (já expirado); relógio avançado com renovação no carrinho       |
| RF-ALU-15 | Comprar jogo alugado: preço normal, sem reembolso, aluguel `encerrado` e jogo em “Comprados”. Por jogo, no máximo um aluguel ativo ou agendado.                                                                                                                              | Comprar Noite sem Lua; `/biblioteca`                                             |
| RF-ALU-16 | “Alugados” mostra “Começa em”, “Vence em DD/MM/AAAA às 00:00” + “Faltam N dias” (“Último dia” com 1), “Expirou em” ou “Comprado em”, com “Jogar”, “Renovar” ou “Alugar de novo”. Carregando: “Carregando...”; vazia: “Você ainda não alugou jogos”.                          | `/biblioteca?aba=alugados`                                                       |
| RF-ALU-17 | “Jogar” libera compra, aluguel ativo ou plano. Agendado: 403 “Seu aluguel começa em DD/MM/AAAA.”; expirado: 403 “Seu aluguel expirou.”; sem o jogo: 404 “Este jogo não está na sua biblioteca.”.                                                                             | “Jogar”; `POST /api/library/{jogo_id}/play`                                      |
| RF-ALU-18 | Aluguel de outra sessão ou inexistente: 404 “Aluguel não encontrado.”.                                                                                                                                                                                                       | `GET /api/rentals/{id}` com id de outra sessão                                   |

## Assinatura (RF-ASS)

Detalhe em `/docs/07-assinatura`. Datas em dias de Brasília, pelo relógio da sessão; cobranças às 00:00.

| ID        | O que esperar                                                                                                                                                                                                                                                                                       | Onde conferir                                                   |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| RF-ASS-01 | Básico R$ 29,90/mês (10 jogos) e Premium R$ 49,90/mês (20 jogos, inclui os do Básico). Comparativo visível para todos, com “Ver os jogos do plano”; sem login, os botões levam ao login.                                                                                                            | `/assinatura`; `/jogos?plano=basico`                            |
| RF-ASS-02 | Teste grátis: status `teste`, sem cobrança, cobre hoje e os 6 dias seguintes, primeira cobrança às 00:00 de hoje + 7 (início 05/12: cobrança 12/12). Uma vez por sessão, só para quem nunca assinou: depois, 409 “Você já usou o teste grátis.” e o botão some. Cartão de recusa: 402, nada criado. | “Começar teste grátis de 7 dias”; `POST /api/subscription`      |
| RF-ASS-03 | Sem teste, cobra na hora: aprovado deixa `ativa` com âncora no dia de hoje e cobrança AS-0001 no histórico; recusado: 402, nada criado. Já com assinatura: 409 “Você já tem uma assinatura.”.                                                                                                       | “Assinar”; `POST /api/subscription`; `GET /api/subscription`    |
| RF-ASS-04 | Próxima cobrança no dia âncora do mês seguinte; mês sem esse dia usa o último dia, e a âncora volta depois (31/01: 28/02, 31/03, 30/04). Assinou 15/12: próxima 15/01.                                                                                                                              | “Próxima cobrança” em `/assinatura`; relógio avançado mês a mês |
| RF-ASS-05 | Status mostrados como “Em teste grátis”, “Ativa”, “Cancelada” (acesso até o fim do período), “Pagamento pendente” (sem acesso) e encerrada. No máximo uma assinatura não encerrada por sessão.                                                                                                      | `/assinatura`; `GET /api/subscription`                          |
| RF-ASS-06 | Ao avançar o relógio, cada cobrança vencida é processada em ordem, uma por mês, datada no dia da cobrança, nunca duas vezes o mesmo ciclo. Recusada: `pendente`; pendente há 7 dias ou cancelada no fim do período: `encerrada`.                                                                    | Histórico de cobranças; relógio avançado vários meses           |
| RF-ASS-07 | Cartão com as regras do checkout, sem parcelas; vencido: 422 “Cartão vencido.” em `cartao.validade`. `4000 0000 0000 0341` aprova ao assinar e recusa as renovações; cartão salvo vencido recusa a renovação com “Cartão vencido.”. A API guarda só o final e a validade.                           | Formulário de cartão; `GET /api/subscription` (só “final 1111”) |
| RF-ASS-08 | Upgrade em `ativa`: vale na hora e cobra (4990 − 2990) × dias restantes ÷ dias do período, arredondado ao centavo (30 dias, 10 restantes: R$ 6,67; último dia: R$ 0,67); âncora e próxima cobrança não mudam. Em `teste`: na hora, sem cobrança.                                                    | “Mudar para Premium”; `PATCH /api/subscription`; histórico      |
| RF-ASS-09 | Downgrade em `ativa`: agendado para a próxima cobrança (“Muda para Básico em DD/MM/AAAA”), Premium até lá, sem reembolso; pedir Premium desfaz. Em `teste`: na hora. Mesmo plano: 409 “Você já está neste plano.”.                                                                                  | `/assinatura`; `PATCH /api/subscription`                        |
| RF-ASS-10 | Mudar de plano em `pendente`: 409 “Pague a cobrança pendente antes de mudar de plano.”; `cancelada`: 409 “Reative a assinatura antes de mudar de plano.”; `encerrada`: 409 “Esta assinatura terminou. Assine de novo.”.                                                                             | `PATCH /api/subscription`                                       |
| RF-ASS-11 | Cancelar (diálogo “Cancelar assinatura?”): `cancelada`, “Acesso até DD/MM/AAAA”, downgrade descartado. Em `pendente`: encerra na hora. De novo: 409 “Esta assinatura já foi cancelada.”.                                                                                                            | “Cancelar assinatura”; `DELETE /api/subscription`               |
| RF-ASS-12 | Reativar só em `cancelada` antes do fim: volta ao status anterior com as mesmas datas, sem cobrança. Outro status: 409 “Só uma assinatura cancelada pode ser reativada.”.                                                                                                                           | “Reativar”; `POST /api/subscription/reactivate`                 |
| RF-ASS-13 | Trocar o cartão verifica o novo (recusa: 402, antigo mantido). Em `pendente`, paga na hora: aprovado vira `ativa` no ciclo pendente. “Pagar agora” cobra o cartão salvo; outro status: 409.                                                                                                         | `PUT /api/subscription/card`; `POST /api/subscription/retry`    |
| RF-ASS-14 | Plano dá acesso só em `teste`, `ativa` ou `cancelada`. Sem acesso: 403 “Sua assinatura está com pagamento pendente.”, “Este jogo está no plano Premium.” ou “Assine o plano Básico para jogar.” (ou “Premium”).                                                                                     | “Jogar” num jogo do plano; `POST /api/library/{jogo_id}/play`   |
| RF-ASS-15 | Jogo do plano com acesso: não aluga (409 “Este jogo está incluso na sua assinatura.”), mas compra pelo preço normal; detalhe mostra “Incluso na sua assinatura”. Downgrade ou fim tiram o acesso do plano, nunca o de compras e aluguéis.                                                           | `/jogos/noite-sem-lua` e `/jogos/arena-de-gelo` com assinatura  |
| RF-ASS-16 | “Minha assinatura” mostra plano, status, “Próxima cobrança: R$ X em DD/MM/AAAA” ou “Acesso até”, cartão “final 1111” e downgrade agendado. Pendente: aviso “Não conseguimos cobrar a sua assinatura: \<motivo> Atualize o cartão até DD/MM/AAAA para não perder o acesso.”.                         | `/assinatura`                                                   |
| RF-ASS-17 | Histórico com número (AS-0001...), data, descrição, valor, cartão e status (“Aprovada”, “Recusada: \<motivo>”). Vazio: “Nenhuma cobrança ainda.”. Recusa com cartão digitado na hora não entra.                                                                                                     | Histórico em `/assinatura`; `GET /api/subscription`             |
| RF-ASS-18 | Aba “Do plano” com os jogos do plano e “Jogar”. Sem assinatura com acesso: “Você não tem uma assinatura ativa”; pendente: aviso e “Jogar” desativado.                                                                                                                                               | `/biblioteca?aba=plano`                                         |

## Área do usuário (RF-USR)

Detalhe em `/docs/08-area-do-usuario`. Tudo exige login.

| ID        | O que esperar                                                                                                                                                                                                                                                                            | Onde conferir                                                                        |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| RF-USR-01 | Busca por nome na aba aberta, sem diferenciar maiúsculas e acentos; ordem “Nome (A–Z)” (padrão), “Nome (Z–A)” e “Adicionados recentemente”. Busca, ordem e aba no endereço (`?busca=&ordem=&aba=`). Sem resultado: “Nenhum jogo encontrado para “\<termo>”.”.                            | `/biblioteca`                                                                        |
| RF-USR-02 | Com acesso: nome do jogo, “Jogando agora”, tempo em mm:ss, o minijogo e “Pontuação: N”; “Sair do jogo” volta à biblioteca. Sem acesso: a mensagem da API e “Voltar à biblioteca”, sem minijogo. Slug inexistente: página de não encontrado.                                              | `/jogar/{slug}`; `POST /api/library/{jogo_id}/play`                                  |
| RF-USR-03 | Minijogo: “Pontos: 0”, cada clique em “Clique para pontuar” soma 1, “Pausar”/“Continuar” param e retomam, “Você venceu!” aos 10. A pontuação da tela acompanha a do minijogo.                                                                                                            | `/jogar/torres-de-cristal`                                                           |
| RF-USR-04 | Nome de exibição obrigatório, 2 a 40 caracteres sem os espaços das pontas; bio opcional até 160 com “N/160”; usuário ou e-mail só leitura. Salvar: “Perfil atualizado.” e o nome novo no menu da conta. Erro: 422 no campo.                                                              | `/perfil`; `PATCH /api/profile`; `GET /api/auth/me`                                  |
| RF-USR-05 | Preferências salvam na hora, sem botão; se falhar, voltam ao estado anterior com o erro. Padrão: “Receber ofertas por e-mail” desligada, “Avisos de aluguel e assinatura” ligada, “Esconder jogos 18+” desligada.                                                                        | `/perfil`; `GET /api/profile` (`preferencias`)                                       |
| RF-USR-06 | Foto: só PNG, JPEG ou WebP reconhecidos pelo conteúdo (um .txt renomeado para .png é recusado), até 1 MB (1.048.576 bytes). Envio acima de 10 MB: 413. Mostra prévia e “Enviando...”; a foto aparece no perfil e no menu; “Remover foto” volta às iniciais.                              | “Enviar foto” em `/perfil`; `POST /api/profile/avatar`, `DELETE /api/profile/avatar` |
| RF-USR-07 | “Histórico da conta” com Data, Tipo, Número, Descrição, Valor e Status, juntando pedidos (até 3 nomes, depois “e mais N”), cobranças da assinatura e adições à lista de desejos (“Adicionou \<jogo>”, que fica mesmo se o jogo sair da lista). Conta de homologação começa com 3 linhas. | `/perfil`; `GET /api/profile/history`                                                |
| RF-USR-08 | Ordem por Data (padrão, decrescente) ou Valor, clicando no cabeçalho, alternando o sentido; sem valor sempre por último; empate por data decrescente. 10 por página, “Anterior”, “Próxima”, “Página N de M”. Vazio: “Nada por aqui ainda.”.                                              | `/perfil`; `GET /api/profile/history?pagina=&ordem=&direcao=`                        |
| RF-USR-09 | Cartão do jogador com foto ou iniciais, nome, “Membro desde DD/MM/AAAA”, jogos com acesso agora (sem repetir), jogos na lista de desejos e total de pedidos (qualquer status). Toggle “Perfil público” grava e mostra “Salvo”.                                                           | Topo de `/perfil` (elemento `gb-cartao-jogador`, com Shadow DOM)                     |
| RF-USR-10 | Lista de desejos até 30 jogos, item novo no fim. Recusa jogo já comprado, já na lista, lista cheia e jogo inexistente, cada um com sua mensagem. Alugados e do plano podem entrar. No detalhe: “Adicionar à lista de desejos” e “Na sua lista de desejos” (clicar remove).               | `/jogos/{slug}`; `POST /api/wishlist`                                                |
| RF-USR-11 | Cada item: posição, capa, nome, preço atual (promoção com o antigo riscado e selo “Em promoção”), data de entrada, “Adicionar ao carrinho” e “Remover”. Vazia: “Sua lista de desejos está vazia.” com link para `/jogos`.                                                                | `/lista-de-desejos`; `GET /api/wishlist`                                             |
| RF-USR-12 | Reordenação pela alça “Arrastar \<nome>” (mouse e toque) ou teclado (espaço pega e solta, setas movem, Esc cancela); salva na hora e sobrevive ao recarregar; se falhar, volta à ordem anterior.                                                                                         | `/lista-de-desejos`; `PUT /api/wishlist/order`                                       |
| RF-USR-13 | No celular: histórico em cartões abaixo de 640 px com “Ordenar por”, sem rolagem horizontal; abas da biblioteca rolam na horizontal; minijogo em 16:9 na largura toda; menu lateral com todos os itens da conta.                                                                         | DevTools em modo celular (360 px)                                                    |

## Notificações e incidentes (RF-NOT)

Detalhe em `/docs/09-notificacoes-e-incidentes`. Os incidentes são falhas simuladas (fora do ar, pagamento fora, manutenção, lentidão, queda de conexão): o requisito é o site se comportar bem quando eles acontecem. Como dispará-los está no Anexo.

### Notificações

| ID        | O que esperar                                                                                                                                                                                                                                                                                                                                                                                                                         | Onde conferir                                                                       |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| RF-NOT-01 | Avisos com título e link: “Pedido GB-XXXX confirmado” (`/pedidos/{id}`), “Seu aluguel vence amanhã” (24 h ou menos) e “Seu aluguel terminou” (`/biblioteca?aba=alugados`), “Seu teste grátis termina amanhã”, “Cobrança da assinatura aprovada”, “Pagamento da assinatura recusado” (`/assinatura`), “Promoção termina amanhã” (`/jogos/{slug}`), “Manutenção programada” e “Manutenção concluída”. Mensagens exatas na documentação. | Sino; `GET /api/notifications`; `/docs/09-notificacoes-e-incidentes`                |
| RF-NOT-02 | Cada aviso por data sai uma vez por objeto; renovação gera aviso para o novo vencimento. Relógio que pula aviso e vencimento: só “Seu aluguel terminou”. Promoção já acabada não avisa. Avançar 1 dia faz o aviso de Noite sem Lua chegar em segundos.                                                                                                                                                                                | Sino após `POST /api/test/clock/advance`                                            |
| RF-NOT-03 | “Avisos de aluguel e assinatura” desligada: não saem avisos de aluguel, teste e cobrança; os outros saem. Conta do cadastro recebe por e-mail “aluguel vencendo” e “teste terminando” e, com ofertas ligada, “promoção terminando”.                                                                                                                                                                                                   | `/perfil` > Preferências; sino; `/inbox`                                            |
| RF-NOT-04 | Sino com contador de não lidas (até “9+”, texto acessível como “3 não lidas”); painel com as 20 mais novas, “há N minutos” pelo relógio da sessão, não lidas destacadas. Clicar marca como lida e navega; “Marcar todas como lidas” zera; vazio: “Nenhuma notificação por enquanto.”; Esc ou clique fora fecha e o foco volta ao sino.                                                                                                | Botão “Notificações” no cabeçalho; `POST /api/notifications/{id}/read`, `/read-all` |
| RF-NOT-05 | Notificação nova chega ao vivo em todas as abas da sessão e vira toast no canto inferior direito (some em 6 s, “Fechar”, no máximo 3, o mais antigo sai primeiro). Reconectar não repete toasts; o que veio ao abrir a página não vira toast.                                                                                                                                                                                         | Duas abas abertas fazendo uma compra; `GET /api/notifications/stream`               |
| RF-NOT-06 | O canal ao vivo reconecta sozinho. Página parada: com o site fora, mostra o aviso em cerca de 8 a 12 s; com a sessão vencida, vai a `/login?expirou=1` em cerca de 10 s. O canal aberto não mantém a sessão viva.                                                                                                                                                                                                                     | Página aberta sem cliques, com incidente ou relógio do login avançado               |

### Comportamento nos incidentes

| ID        | O que esperar                                                                                                                                                                                                                                                                                                                                              | Onde conferir                                          |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| RF-NOT-07 | Fora do ar: toda rota da sessão responde 503 “O GameBug está fora do ar no momento. Tente de novo em instantes.”; manutenção: 503 “Estamos em manutenção. Voltamos em instantes.”. Problem Details com `title` “Serviço indisponível”, `Retry-After` e `motivo`. Não são afetados: login, `/api/health`, documentação da API, visitantes e outras sessões. | Qualquer rota durante o incidente (Anexo); aba Network |
| RF-NOT-08 | Aviso de página inteira por cima da página (“O GameBug está fora do ar” ou “Estamos em manutenção”, a mensagem, “Tentaremos de novo em N s”, “Tentar de novo” com o foco), resto da tela inerte. A página de baixo continua preenchida. Ao voltar, o aviso some e aparece “Conexão restabelecida.”.                                                        | Formulário preenchido quando o incidente começa        |
| RF-NOT-09 | Ação respondida com 503 não altera nada; carrinho e cupom ficam iguais; a sessão continua válida depois do incidente.                                                                                                                                                                                                                                      | `/carrinho` e `/pedidos` antes e depois                |
| RF-NOT-10 | Pagamento fora: só as rotas de pagamento respondem 503 “O pagamento está indisponível no momento. Tente de novo em instantes.”; checkout e assinatura mostram a mensagem perto do botão com “Tentar de novo”, formulário preenchido, nenhum pedido criado.                                                                                                 | `/checkout`, `/assinatura`; `/pedidos`                 |
| RF-NOT-11 | Manutenção avisada: toast e sino “Manutenção programada” e faixa “Manutenção em N s” no topo até começar; no fim, “Manutenção concluída”.                                                                                                                                                                                                                  | Incidente `manutencao` com `aviso_segundos`            |
| RF-NOT-12 | Lentidão: botões com “Processando...” e, acima de 5 s, “Isso está demorando mais que o normal.”.                                                                                                                                                                                                                                                           | Incidente `lentidao` com `atraso_ms: 6000`             |
| RF-NOT-13 | Queda de conexão: “Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.” com “Tentar de novo”. No checkout, tentar de novo mostra o pedido já criado, sem duplicar nem cobrar de novo; nas outras ações, não repete o que já foi gravado.                                                                                         | Incidente `queda_conexao` e “Pagar”; `/pedidos`        |
| RF-NOT-14 | Renovações e fim do teste grátis esperam o fim do incidente e depois acontecem com as datas originais.                                                                                                                                                                                                                                                     | Histórico em `/assinatura` depois do incidente         |

## Requisitos não funcionais (RNF)

| ID     | O que esperar                                                                                                                                                                                             | Onde conferir                                                       |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| RNF-01 | **Acessibilidade.** Login, catálogo, carrinho, checkout, aluguel, assinatura e perfil funcionam só com teclado, com foco visível; todo campo tem rótulo; erros e avisos são anunciados ao leitor de tela. | Navegação com Tab; leitor de tela NVDA; extensão axe DevTools       |
| RNF-02 | **Celular.** Tudo funciona em 360 px de largura, sem rolagem horizontal, com menu lateral e filtros próprios do celular.                                                                                  | DevTools em modo dispositivo; um celular real                       |
| RNF-03 | **Navegadores.** Funciona nas versões atuais de Chrome, Edge e Firefox.                                                                                                                                   | Os fluxos principais em cada navegador                              |
| RNF-04 | **Senhas e tokens.** A senha nunca volta numa resposta; os cookies de sessão são `HttpOnly` e `SameSite=Strict` (e `Secure` em produção); `document.cookie` no console não mostra os tokens.              | Respostas na aba Network; Application > Cookies; console            |
| RNF-05 | **Entradas hostis.** Texto digitado (nome, bio, comentário, busca, cupom) aparece como texto: `<script>` ou `<img onerror>` nunca executam. Corpo JSON acima de 100 KB: 413.                              | Campos do perfil, avaliações e busca; requisição grande pela API    |
| RNF-06 | **Cabeçalhos de segurança.** As páginas trazem `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` e `Permissions-Policy`; em produção, também `Strict-Transport-Security`.   | Response Headers de `/` e de `/api/health` na aba Network           |
| RNF-07 | **Redirecionamento seguro.** O “voltar para” do login só leva a páginas do próprio site; endereço externo leva à home.                                                                                    | `/login?volta=https://exemplo.com` e `/login?volta=//exemplo.com`   |
| RNF-08 | **Limite de requisições (só produção).** Acima do limite por IP: 429 “Muitas requisições” com `Retry-After` em segundos. Em homologação não há limite.                                                    | Site publicado; `/docs/90-guia-de-teste`, seção “No site publicado” |
| RNF-09 | **Concorrência.** Duas requisições iguais ao mesmo tempo (dois cliques em “Pagar”, duas abas) nunca duplicam pedido, cobrança, avaliação ou item.                                                         | Requisições paralelas pela API; `/pedidos`                          |
| RNF-10 | **Contrato da API.** Toda resposta tem os campos, tipos e status do esquema publicado.                                                                                                                    | `/api/openapi.json` comparado às respostas reais                    |
| RNF-11 | **Carregamento.** Toda lista ou página que espera dados mostra um estado de carregamento (esqueleto ou “Carregando...”) e nunca o estado vazio antes da resposta.                                         | Aba Network com “Slow 3G”; `/jogos`, `/biblioteca`, avaliações      |

## Anexo: ferramentas de homologação

Nada deste anexo vai para produção. São recursos para montar cenários sem esperar dias. Detalhe completo em `/docs/90-guia-de-teste`.

### Contas de homologação

Todas com a senha `gamebug123`, login pelo nome de usuário. Cada login cria uma sessão isolada, com dados próprios: vários testes podem usar a mesma conta ao mesmo tempo.

| Conta                   | Use para validar                                                        |
| ----------------------- | ----------------------------------------------------------------------- |
| `qa_user`               | Referência: se comporta conforme os requisitos                          |
| `auth_bug_user`         | Login e sessão (RF-AUT)                                                 |
| `checkout_bug_user`     | Carrinho, cupom, checkout e pedidos (RF-CMP)                            |
| `rental_bug_user`       | Aluguel (RF-ALU)                                                        |
| `subscription_bug_user` | Assinatura (RF-ASS)                                                     |
| `profile_bug_user`      | Área do usuário (RF-USR)                                                |
| `resilience_bug_user`   | Notificações e incidentes (RF-NOT)                                      |
| `visual_bug_user`       | Catálogo, parte visual (RF-CAT)                                         |
| `slow_user`             | Catálogo sob lentidão                                                   |
| `flaky_user`            | Catálogo com falhas intermitentes                                       |
| `unstable_user`         | Incidentes sem aviso, agendados pela seed do login                      |
| `chaos_user`            | Versão sorteada pela seed do login: a mesma seed repete o mesmo cenário |

Contas criadas em “Criar conta” (com um e-mail fictício, como `qa+teste1@exemplo.test`) também se comportam como a referência.

### Estado inicial e reset

- Contas de homologação começam com Torres de Cristal e Arena de Gelo comprados, os pedidos GB-0001 a GB-0003, o aluguel de Reino de Quartzo expirado e o de Noite sem Lua ativo vencendo em 2 dias, sem assinatura.
- `POST /api/test/reset`, ou “Resetar dados de teste” em “Minha sessão”, volta a sessão a esse estado.

### Relógios

| Relógio    | Para quê                                                         | Como                                                                                   |
| ---------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Do produto | Aluguel, assinatura, promoções, validade do cartão, prazo do Pix | `POST /api/test/clock/advance` com `{ "dias": 8 }`; `POST /api/test/clock/reset` volta |
| Do login   | Token (15 min), inatividade (30 min), duração máxima (2 h)       | O mesmo avanço com `"afeta_login": true`                                               |
| Da conta   | Prazo dos códigos de e-mail (24 h e 15 min)                      | `POST /api/test/account-clock/advance` com `{ "email": "...", "minutos": 16 }`         |

O relógio só anda para frente. Avançar o relógio do produto não desloga.

### Cartões e cupons

| Cartão                                          | Resultado                                              |
| ----------------------------------------------- | ------------------------------------------------------ |
| `4111 1111 1111 1111` (e qualquer outro válido) | Aprovado                                               |
| `4000 0000 0000 0002`                           | “Pagamento recusado pelo emissor.”                     |
| `4000 0000 0000 9995`                           | “Saldo insuficiente.”                                  |
| `4000 0000 0000 0341`                           | Aprova ao assinar, recusa nas renovações da assinatura |

Cupons: `BEMVINDO10`, `MENOS20`, `VERAO2025` (expirado) e `UMAVEZ`, com as regras de RF-CMP-06.

### Incidentes sob comando

`POST /api/test/incident` com `{ "tipo": "fora_do_ar", "segundos": 30 }`. Tipos: `fora_do_ar`, `pagamento_fora`, `manutencao` (com `aviso_segundos`), `lentidao` (com `atraso_ms`) e `queda_conexao`. `DELETE /api/test/incident` encerra. Valem só para a sessão que disparou.

### Caixa de e-mail

`/inbox` mostra os e-mails enviados a qualquer endereço fictício: confirmação de cadastro, recuperação de senha, pedidos e avisos.
