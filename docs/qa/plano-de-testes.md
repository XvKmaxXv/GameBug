# GameBug — Plano de testes para o QA contratado

Versão de 18/12/2026.

## Sua missão

Você entra como a primeira pessoa de QA do GameBug e começa do zero: hoje não existe nenhum caso de teste, nenhuma suíte automatizada e nenhum relatório de qualidade. Ao fim do trabalho, o GameBug espera ter um plano de testes, casos manuais das 9 áreas do produto, suítes automatizadas de API e de interface rodando no CI, e um registro dos defeitos encontrados.

O GameBug é uma loja de jogos fictícios: catálogo, compra, aluguel, assinatura, área do usuário e notificações em tempo real. Jogos, pagamentos e dados são de mentira, então você pode comprar, cancelar e quebrar à vontade.

O site tem uma particularidade que guia todo o trabalho: alguns usuários de teste carregam defeitos no produto, e outros não. O `qa_user` sempre se comporta como a documentação manda. Os demais usuários (por exemplo, o `checkout_bug_user`) usam o mesmo site, mas algo neles está errado. Seu trabalho é provar o comportamento certo com o `qa_user` e encontrar, reproduzir e reportar o que está errado nos outros. Ninguém vai lhe dizer quais são os defeitos.

**O que você entrega:**

| Entregável                                       | Onde fica                                  |
| ------------------------------------------------ | ------------------------------------------ |
| Plano de testes (este documento, mantido em dia) | Aqui                                       |
| Casos de teste manuais, por área                 | Planilha ou ferramenta de gestão de testes |
| Repositório de testes com suíte de API           | Git, repositório próprio (`gamebug-tests`) |
| Suíte de interface (E2E)                         | O mesmo repositório                        |
| Pipeline de CI com relatório                     | GitLab CI ou GitHub Actions                |
| Relatórios de bug                                | Quadro de issues, desde o primeiro defeito |
| Relatório final de qualidade                     | Documento                                  |

O código do site não é seu: você testa o GameBug como um cliente o usaria, pela tela e pela API pública. Nada de olhar o código-fonte para descobrir defeitos.

## O produto

O GameBug tem 9 áreas, e cada uma tem uma página de regras e critérios de aceite em `/docs`. A tabela é o mapa do que você vai testar; os detalhes ficam nas páginas.

| Área                      | O que o cliente faz                                                                      | Telas                                                           | Regras                               |
| ------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------ |
| Autenticação              | Entra, sai, mantém a sessão (tokens, renovação, inatividade, duração máxima)             | `/login`, “Minha sessão”                                        | `/docs/01-autenticacao`              |
| Cadastro e recuperação    | Cria conta, confirma o e-mail, recupera a senha                                          | `/cadastro`, `/confirmar`, `/esqueci-senha`, `/redefinir-senha` | `/docs/02-cadastro-e-recuperacao`    |
| Caixa de e-mail           | Lê os e-mails que o site “enviou” (o site nunca envia e-mail de verdade)                 | `/inbox`                                                        | `/docs/03-caixa-de-email`            |
| Catálogo                  | Busca, filtra, ordena, pagina, vê o detalhe e avalia jogos. Aberto sem login             | `/`, `/jogos`, `/jogos/{slug}`                                  | `/docs/04-catalogo`                  |
| Carrinho e compra         | Monta o carrinho, aplica cupom, paga com cartão ou Pix, vê os pedidos                    | `/carrinho`, `/checkout`, `/pedidos`                            | `/docs/05-carrinho-e-compra`         |
| Aluguel                   | Aluga por 3, 7 ou 14 dias, escolhe o início, renova, joga até vencer                     | Detalhe do jogo, `/biblioteca`                                  | `/docs/06-aluguel`                   |
| Assinatura                | Assina Básico ou Premium, faz teste grátis, troca de plano, cancela                      | `/assinatura`                                                   | `/docs/07-assinatura`                |
| Área do usuário           | Biblioteca, “Jogar”, perfil, foto, histórico, lista de desejos, celular                  | `/biblioteca`, `/jogar/{slug}`, `/perfil`, `/lista-de-desejos`  | `/docs/08-area-do-usuario`           |
| Notificações e incidentes | Recebe avisos ao vivo (sino e toasts) e usa o site durante quedas, manutenção e lentidão | Todas                                                           | `/docs/09-notificacoes-e-incidentes` |

Tudo o que a tela faz passa por uma API REST em `/api`. Ela tem contrato publicado (Swagger) e erros no padrão Problem Details (RFC 9457), com mensagens em português. Dados inválidos respondem 422.

As áreas se cruzam, e é nos cruzamentos que mora o risco: um jogo comprado não pode ser alugado, a assinatura dá acesso a jogos que também estão no carrinho, um Pix vencido libera o jogo para outra compra. As páginas de Aluguel e Assinatura têm seções próprias de “cruzamentos”.

## Ambiente, acessos e ferramentas de teste

Você testa o GameBug rodando no seu computador, com Docker, em `http://127.0.0.1:8180`. Localmente não há limite de requisições, e nada do que você fizer afeta outra pessoa.

**Endereços:**

| O quê                                                      | Endereço                                      |
| ---------------------------------------------------------- | --------------------------------------------- |
| Site                                                       | `http://127.0.0.1:8180`                       |
| Documentação do produto                                    | `http://127.0.0.1:8180/docs`                  |
| Guia de teste (usuários e ferramentas)                     | `http://127.0.0.1:8180/docs/90-guia-de-teste` |
| Contrato da API (Swagger)                                  | `http://127.0.0.1:8180/api/docs`              |
| Contrato em JSON (para gerar clientes ou validar esquemas) | `http://127.0.0.1:8180/api/openapi.json`      |
| Caixa de e-mail simulada                                   | `http://127.0.0.1:8180/inbox`                 |

Use `127.0.0.1`, não `localhost`: no Windows, `localhost` pode cair em outro programa.

### Usuários de teste

Todos usam a senha `gamebug123` e entram pelo nome de usuário. Cada login cria uma sessão própria, com dados próprios, então vários testes podem usar o mesmo usuário ao mesmo tempo.

| Usuário                 | Papel no seu trabalho                                                 |
| ----------------------- | --------------------------------------------------------------------- |
| `qa_user`               | Referência. Sempre correto: é contra ele que os testes provam a regra |
| `auth_bug_user`         | Suspeito na área de login e sessão                                    |
| `checkout_bug_user`     | Suspeito em carrinho, cupom, checkout e pedidos                       |
| `rental_bug_user`       | Suspeito em aluguel                                                   |
| `subscription_bug_user` | Suspeito em assinatura                                                |
| `profile_bug_user`      | Suspeito na área do usuário                                           |
| `resilience_bug_user`   | Suspeito em notificações e incidentes                                 |
| `visual_bug_user`       | Suspeito de defeitos visuais no catálogo                              |
| `slow_user`             | Lentidão e carregamentos demorados                                    |
| `flaky_user`            | Falhas intermitentes                                                  |
| `unstable_user`         | Incidentes de surpresa durante a sessão                               |
| `chaos_user`            | Defeitos sorteados a cada login, repetíveis com uma seed              |

Sem login não há defeitos: um visitante sempre vê o comportamento correto. Contas criadas em “Criar conta” também são corretas, exceto as de e-mail terminado em `@auth-bug.test`, que têm defeitos de login, cadastro e recuperação.

### Ferramentas para montar cenários

O site tem rotas que não fazem parte do produto e existem só para você não depender de espera nem de dados soltos. Todas estão no Swagger, na seção “Ferramentas de teste”.

| Ferramenta         | Para quê                                                                                   | Como                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| Reset da sessão    | Voltar carrinho, biblioteca, aluguéis, assinatura, perfil e notificações ao estado inicial | `POST /api/test/reset` ou “Resetar dados de teste” em “Minha sessão”                |
| Relógio do produto | Vencer aluguel, cobrar assinatura, encerrar promoção, vencer Pix                           | `POST /api/test/clock/advance` com `{ "dias": 8 }`                                  |
| Relógio do login   | Vencer o token (15 min), a inatividade (30 min) e a sessão (2 h)                           | O mesmo avanço com `"afeta_login": true`                                            |
| Relógio da conta   | Vencer códigos de confirmação e de recuperação de senha                                    | `POST /api/test/account-clock/advance`                                              |
| Incidentes         | Derrubar o site, o pagamento, pré-avisar manutenção, deixar lento, cortar a conexão        | `POST /api/test/incident`                                                           |
| Seed               | Repetir os defeitos do `chaos_user` e a agenda de surpresas do `unstable_user`             | Campo “Seed” em “Opções de teste” no login                                          |
| Cartões mágicos    | Aprovar, recusar, faltar saldo, recusar só na renovação                                    | `4111 1111 1111 1111` aprova; `4000 0000 0000 0002` recusa (lista completa no guia) |
| Cupons             | Desconto percentual, fixo, expirado e de uso único                                         | `BEMVINDO10`, `MENOS20`, `VERAO2025`, `UMAVEZ`                                      |
| Caixa de e-mail    | Ler códigos e links de confirmação, recuperação e pedidos                                  | `GET /api/inbox?to=<e-mail>`                                                        |

Todo usuário de teste começa no mesmo estado conhecido: 2 jogos comprados (pedidos GB-0001 e GB-0002), 2 aluguéis (um ativo, um expirado, do pedido GB-0003) e nenhuma assinatura. Esse estado inicial é a base de muitos casos de teste; o guia de teste descreve cada detalhe.

## Fontes de verdade

Um resultado só é defeito quando contraria uma destas três fontes, nesta ordem:

1. **A documentação do produto** (`/docs`): regras de negócio, mensagens exatas e critérios de aceite no formato Dado/Quando/Então. É de onde saem os casos de teste.
2. **O contrato da API** (Swagger, `/api/docs`): rotas, campos, tipos, status codes e formato de erro.
3. **O `qa_user`**: o que ele vê é sempre o que a documentação descreve. Quando a documentação não for clara, rode o mesmo passo com o `qa_user` e use o resultado como referência.

Regras práticas:

- Mensagens, valores e datas são comparados exatamente como a documentação escreve (“Você já avaliou este jogo.”, com o ponto final).
- Datas de regra de negócio são no horário de Brasília (UTC−3) e seguem o relógio da sessão, não o relógio do seu computador.
- Valores em dinheiro têm centavos: confira arredondamento em parcelas, descontos e proporcionais.
- Se a documentação e o `qa_user` discordarem, isso também é um achado: reporte como dúvida de requisito, com os dois lados.

## Estratégia de testes

A maior parte das regras é provada pela API, que é rápida e estável; a interface cobre as jornadas críticas e o que só existe na tela. Antes de automatizar, cada área passa por exploração manual: é ali que você aprende o produto e acha os primeiros defeitos.

| Nível               | O que cobre                                                                                         | Ferramenta                                                | Volume esperado        |
| ------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ---------------------- |
| Exploratório manual | Cada área, sessões de 60 a 90 min com um objetivo (charter), com `qa_user` e com o suspeito da área | Navegador + DevTools                                      | 2 a 3 sessões por área |
| Casos manuais       | Critérios de aceite da documentação, um caso por critério, mais bordas                              | Planilha ou gestão de testes                              | 150 a 250 casos        |
| API                 | Regras de negócio, validações (422), permissões (401/403/404), contrato, isolamento entre sessões   | Ferramenta de API da sua escolha + validação de esquema   | A maior suíte          |
| Interface (E2E)     | Jornadas ponta a ponta, mensagens na tela, estados de carregamento e erro, celular                  | Ferramenta de automação de interface da sua escolha       | 30 a 60 testes         |
| Acessibilidade      | Teclado, foco, nomes acessíveis, anúncios de erro                                                   | axe-core + teclado manual                                 | Telas principais       |
| Visual              | Layout, sobreposição, cortes, celular                                                               | Comparação de screenshots (da ferramenta ou de um plugin) | Catálogo e telas-chave |
| Resiliência         | Comportamento durante quedas, manutenção, lentidão e conexão cortada; idempotência do checkout      | Incidentes de teste + automação de interface              | Uma suíte própria      |

**Prioridade por risco.** Comece pelo que mexe com dinheiro e acesso; termine pelo que é aparência.

| Prioridade | Áreas                                                              | Por quê                                                                                               |
| ---------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| 1          | Autenticação, Carrinho e compra                                    | Sem login nada funciona; a compra cobra dinheiro (fictício) e tem cupom, parcelas, Pix e idempotência |
| 2          | Assinatura, Aluguel                                                | Regras de data, cobrança recorrente, proporcional e cruzamentos com compra                            |
| 3          | Catálogo, Área do usuário                                          | Muito uso, regras de busca, filtro, paginação, upload e lista                                         |
| 4          | Cadastro e recuperação, Caixa de e-mail, Notificações e incidentes | Fluxos assíncronos e de tempo real, mais caros de automatizar                                         |

Fora do escopo: carga e estresse (o site é de treino, não tem meta de capacidade), testes de penetração e o painel administrativo do dono do site.

## Repositório de testes

Os testes moram num repositório próprio, `gamebug-tests`, separado do site. A ferramenta é de sua preferência: o GameBug é um site comum (React + API REST) e funciona com qualquer ferramenta de automação web e de API, como Playwright, Cypress, WebdriverIO, Selenium, Robot Framework, Postman/Newman ou REST Assured. Vale preferir uma que cubra API e interface na mesma suíte, com relatório HTML, registro das falhas (trace, vídeo ou prints) e execução em paralelo. Os exemplos deste documento citam Playwright e Cypress só como referência; o método vale para qualquer uma.

| Peça                         | Escolha                                                                                              |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| Linguagem                    | A da ferramenta escolhida (TypeScript, JavaScript, Python, Java...)                                  |
| Testes de API e de interface | A ferramenta escolhida (ex.: `request` e `page` no Playwright, `cy.request` e `cy.visit` no Cypress) |
| Validação de contrato        | Esquemas gerados de `/api/openapi.json` (por exemplo, com `ajv`)                                     |
| Acessibilidade               | axe-core pela integração da ferramenta (`@axe-core/playwright`, `cypress-axe`...)                    |
| Dados                        | Fábricas (`factories/`) que criam e-mails únicos e cenários pela API                                 |
| Configuração                 | `.env` com `BASE_URL=http://127.0.0.1:8180`                                                          |

Estrutura de pastas sugerida:

```
gamebug-tests/
  api/            # um arquivo por área: auth, checkout...
  e2e/            # jornadas de tela
  pages/          # page objects (uma classe por tela)
  clients/        # chamadas de API reutilizáveis (login, reset, relógio)
  fixtures/       # login por usuário, reset antes de cada teste
  factories/      # dados únicos (e-mails, carrinhos)
  schemas/        # esquemas tirados do OpenAPI
  <configuração da ferramenta>
```

Cada teste faz o próprio login (sessão nova), começa com reset e não depende de outro teste.

## Plano de trabalho por fases

1. **Conhecer o produto.** Ler `/docs` inteira e o guia de teste; subir o ambiente; fazer uma sessão exploratória por área com o `qa_user`. Resultado: este plano revisado e a lista de dúvidas de requisito.
2. **Casos manuais.** Um caso por critério de aceite, mais bordas (datas, centavos, limites). Executar com o `qa_user` (tudo passa) e com o suspeito de cada área (reportar o que falhar).
3. **Suíte de API.** Fixtures de login e reset, clientes de relógio e incidentes, testes de prioridade 1 e 2, validação de contrato.
4. **Suíte de interface.** Page objects, jornadas de compra, aluguel e assinatura, celular, acessibilidade e screenshots.
5. **CI.** Pipeline que sobe o GameBug, roda API e interface e publica o relatório.
6. **Resiliência e caos.** Incidentes, `unstable_user` e `chaos_user` com seed.
7. **Fechamento.** Relatório final de qualidade: cobertura por área, defeitos por severidade, riscos que ficam.

As fases se sobrepõem: a suíte de API começa assim que a primeira área tem casos manuais. Não há prazo fixo por fase; avance quando o critério de pronto da fase anterior estiver cumprido (seção “Critérios de pronto e métricas”).

## Backlog de cenários por área

Ponto de partida para os casos de teste. Cada área lista o que provar pela API (regra) e o que provar pela tela (jornada). Os critérios de aceite de cada página de `/docs` completam a lista, e o documento “Bugs S.A. — Contratação de QA e requisitos do GameBug” dá o ID de cada requisito.

| Área                      | Pela API                                                                                                                                                                                              | Pela tela                                                                                                                                       |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Autenticação              | Login certo e errado (mesma mensagem), usuário exato, e-mail sem maiúsculas; token de 15 min; renovação com rotação e janela de 10 s; inatividade de 30 min; sessão de 2 h; logout invalida os tokens | Login e volta à página pedida; renovação silenciosa no meio de uma ação; aviso “Sua sessão expirou”; menu da conta                              |
| Cadastro e recuperação    | Regras dos campos; 409 de e-mail repetido; código de 24 h e de 15 min; reenvio invalida o anterior; esqueci senha sempre 202; redefinir encerra as sessões                                            | Cadastro, confirmação pelo código e pelo link, login, recuperação de ponta a ponta com a `/inbox`                                               |
| Catálogo                  | Busca sem acento, filtros combinados, `preco_max` inclusivo, cada ordem com desempate por nome, paginação, todos os 422, promoção que termina com o relógio, avaliação única                          | Busca com espera de 300 ms, filtros no endereço, rolagem infinita até “Fim da lista”, erro com “Tentar novamente”, detalhe e galeria, carrossel |
| Carrinho e compra         | Limite de 10, duplicados, cada cupom e a base sem promoção, `aviso_cupom`, parcelas e centavos, cartões mágicos, idempotência, preço que mudou, Pix e expiração, isolamento de pedidos                | Compra por cartão e por Pix, cupom aplicado e removido, erros do formulário com foco, contador do carrinho, histórico de pedidos                |
| Aluguel                   | Vencimento às 00:00 de D + N, viradas de mês e ano, status a cada leitura, `dias_restantes`, renovação e limite de 60 dias, cruzamento com compra e assinatura                                        | Painel e calendário (inclusive por teclado), estados do botão “Alugar”, aba “Alugados”, “Jogar” bloqueado e liberado                            |
| Assinatura                | Teste grátis único, âncora e fim de mês, renovações em série, cartão `…0341`, upgrade proporcional, downgrade agendado, cancelar, reativar, pendência e encerramento                                  | Assinar, mudar de plano, cancelar pelo diálogo, aviso de pendência, histórico de cobranças, aba “Do plano”                                      |
| Área do usuário           | Perfil e preferências, upload por tipo real e por tamanho (1 MB e 10 MB), histórico com ordenação e páginas, lista de desejos e limite de 30, reordenação                                             | Foto no menu, toggles que desfazem ao falhar, arrastar e teclado na lista, cartão do jogador (Shadow DOM), minijogo, layout do celular          |
| Notificações e incidentes | Avisos por data com o relógio, uma vez por objeto, preferência de avisos, cada incidente e o que nunca é afetado, 503 com `Retry-After`, ação que não chegou não tem efeito                           | Sino e toasts, duas abas ao vivo, aviso de página inteira sem perder o formulário, “Tentar de novo” no checkout sem duplicar                    |

Cenários que atravessam áreas e costumam render defeitos:

- comprar um jogo alugado e um jogo do plano;
- promoção que acaba com o carrinho aberto e o cupom aplicado;
- pedido pago que tira o jogo da lista de desejos e gera notificação e e-mail;
- duas abas da mesma sessão mexendo no mesmo carrinho;
- o mesmo cenário com o fuso do navegador trocado.

## Usuários com defeitos: como caçar e reportar

Os usuários suspeitos usam o mesmo site que o `qa_user`, mas, logados com eles, algumas regras da sua área saem erradas. Ninguém vai dizer quais. O trabalho é achar, provar e reportar.

### Método: teste diferencial

1. Escreva o caso a partir da documentação, nunca a partir do que o site mostra.
2. Rode com o `qa_user`. Se falhar, o caso está errado (ou você achou uma dúvida de requisito): corrija antes de seguir.
3. Rode o mesmo caso, com os mesmos dados, com o suspeito da área.
4. Diferença entre os dois = defeito candidato. Repita duas vezes, depois de um reset, antes de reportar.

Na automação, isso vira um teste parametrizado pelo usuário: a mesma especificação roda para `qa_user` e para o suspeito, e o relatório mostra quais passos só falham no suspeito.

### Onde olhar com mais cuidado

- **Bordas:** o primeiro e o último valor aceito (8 e 64 caracteres, R$ 100,00 exatos, 00:00 em ponto, 30 e 31 dias).
- **Contas:** centavos, arredondamento, desconto, parcela, proporcional.
- **Status e mensagens:** o status HTTP e o texto exato, não só “deu erro”.
- **Tempo:** avance o relógio e confira de novo; troque o fuso do navegador.
- **Tela contra API:** o número mostrado bate com o que a API devolveu?
- **Intermitência:** com `flaky_user`, rode o mesmo passo várias vezes e anote em quantas falhou.
- **Lentidão:** com `slow_user`, veja se a tela mostra carregamento, não trava e não duplica.

### Usuários com seed

- `chaos_user`: na tela de login, abra “Opções de teste” e informe uma seed. A mesma seed sempre gera o mesmo conjunto de defeitos; seeds diferentes geram conjuntos diferentes. Anote a seed em todo relatório.
- `unstable_user`: a seed define a agenda de incidentes sem aviso da sessão; `GET /api/test/incident` mostra os próximos.
- Sem seed, o site sorteia uma, visível em `GET /api/auth/me` (`sessao.seed`).

### Como reportar

Um defeito por relatório, sempre com: a conta e a seed usadas, o resultado com o `qa_user` (que é a prova do esperado), o requisito ou o critério de aceite violado e os passos reproduzíveis a partir de um reset. Modelo completo na seção “Modelo de relatório de bug e de execução”.

## Padrões de automação

### Localizadores

- Prefira o que o usuário enxerga: o papel com o nome acessível, o rótulo dos campos, o texto das mensagens (`getByRole`, `getByLabel` e `getByText` no Playwright e na Testing Library; `cy.findByRole` com `@testing-library/cypress`). Se o teste não acha um botão pelo papel e pelo nome, isso já pode ser defeito de acessibilidade.
- O site só tem `data-testid` nas telas em que o design previu. Não conte com eles em toda parte; nunca use classes CSS nem caminhos XPath longos.
- Dentro do cartão do jogador (Shadow DOM aberto), veja como a sua ferramenta entra na sombra: o Playwright entra sozinho; no Cypress, use `.shadow()` ou `includeShadowDom: true`; no Selenium, `getShadowRoot()`.
- O minijogo roda num iframe do mesmo domínio (`iframe[title^="Jogo:"]`): `page.frameLocator(...)` no Playwright, `.its("0.contentDocument.body")` ou o plugin `cypress-iframe` no Cypress, `switchTo().frame(...)` no Selenium.

### Dados e independência

- Cada teste faz o próprio login e ganha uma sessão nova e isolada; testes em paralelo não se atrapalham, mesmo com o mesmo usuário.
- Comece cada teste com `POST /api/test/reset`, para partir do estado inicial conhecido.
- Monte o cenário pela API (carrinho, pedido, assinatura, relógio) e use a tela só para o que está sendo testado.
- E-mails de cadastro únicos por teste, como `qa+<timestamp>-<aleatório>@exemplo.test`.
- Nenhum teste depende da ordem ou do resultado de outro.

Exemplo de login pela API seguido de reset, que vale como fixture ou comando reutilizável. Em Playwright:

```ts
// fixtures/sessao.ts
import { test as base, expect } from "@playwright/test";

export const test = base.extend<{ logarComo: (usuario: string) => Promise<void> }>({
  logarComo: async ({ page }, use) => {
    await use(async (usuario) => {
      // o login pela API grava os cookies no mesmo contexto do navegador
      const login = await page.request.post("/api/auth/login", {
        data: { usuario, senha: process.env.SENHA_TESTE },
      });
      expect(login.status()).toBe(200);
      expect((await page.request.post("/api/test/reset")).ok()).toBeTruthy();
    });
  },
});
```

O mesmo em Cypress:

```js
// cypress/support/commands.js
Cypress.Commands.add("logarComo", (usuario) => {
  // o cy.request grava os cookies no navegador do teste
  cy.request("POST", "/api/auth/login", { usuario, senha: Cypress.env("SENHA_TESTE") })
    .its("status")
    .should("eq", 200);
  cy.request("POST", "/api/test/reset");
});
```

### Tempo

- Para regras de data, avance o relógio (`POST /api/test/clock/advance`) em vez de esperar. Prazos da sessão: `"afeta_login": true`. Prazos de e-mail: o relógio da conta.
- Nunca calcule a data esperada com o relógio da sua máquina: leia `agora` em `GET /api/test/clock` e calcule a partir dele, no horário de Brasília.
- Rode a suíte também com outro fuso no navegador (`timezoneId` no Playwright; nas outras ferramentas, a variável de ambiente `TZ` ao abrir o navegador).

### Esperas

- Use as esperas automáticas da ferramenta e asserções que repetem até passar (`expect(locator).toHaveText` e `expect.poll` no Playwright, `.should(...)` no Cypress, esperas explícitas no Selenium). Nunca espera fixa (`waitForTimeout`, `cy.wait(3000)`, `sleep`).
- A busca do catálogo dispara 300 ms depois da digitação: espere a resposta (`page.waitForResponse` no Playwright, `cy.intercept` com `cy.wait("@alias")` no Cypress) ou o resultado na tela.
- Notificações ao vivo e toasts chegam em segundos: asserção que repete, com prazo explícito.
- Incidentes duram segundos reais: encerre sempre com `DELETE /api/test/incident` no `afterEach`, mesmo se o teste falhar.

### Testes instáveis

- Um teste que às vezes passa e às vezes falha com o `qa_user` é defeito do teste: corrija antes de seguir.
- Com `flaky_user` e `slow_user`, a instabilidade é o que está sendo testado: registre quantas vezes falhou em quantas execuções.
- No CI, no máximo uma repetição e registro da falha (por exemplo, `retries: 1` e `trace: "on-first-retry"` no Playwright; `retries: { runMode: 1 }` e vídeo no Cypress). Um teste que só passa na repetição entra no relatório como instável, nunca como verde.

## Modelo de relatório de bug e de execução

### Relatório de bug

```markdown
Título: [Área] O que acontece de errado, numa frase
Área / requisito: Carrinho e compra / RF-CMP-07 (ou o critério de aceite de /docs)
Severidade: Crítica | Alta | Média | Baixa
Conta: checkout_bug_user Seed: (só chaos_user e unstable_user)
Ambiente: http://127.0.0.1:8180, Chrome 1xx, fuso America/Sao_Paulo
Pré-condição: reset feito; relógio avançado 0 dias

Passos:

1. ...
2. ...

Esperado (documentação): ...
Obtido: ...
Com o qa_user: o mesmo passo dá o esperado

Evidência: print, vídeo, trace ou log da ferramenta, ou requisição e resposta (curl)
Reprodução: sempre | intermitente (N de M)
```

| Severidade | Quando                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------- |
| Crítica    | Dinheiro errado, acesso indevido, dados de outra sessão visíveis, fluxo principal impossível |
| Alta       | Regra de negócio errada com contorno difícil                                                 |
| Média      | Regra errada com contorno fácil; status HTTP ou mensagem diferente do contrato               |
| Baixa      | Visual ou texto, sem bloquear nada                                                           |

Boas práticas: um defeito por relatório; título que diz o sintoma e não a causa (“Desconto de 10% sai R$ 9,99 em R$ 100,00”, não “Arredondamento quebrado”); passos que outra pessoa reproduz sem perguntar nada.

### Relatório de execução

Ao fim de cada rodada (manual ou do CI), registre:

| Campo                   | Exemplo                                            |
| ----------------------- | -------------------------------------------------- |
| Rodada                  | Suíte de API, 18/12/2026                           |
| Versão do site testada  | commit ou data da última atualização do GameBug    |
| Casos executados        | 180 (passou 162, falhou 15, bloqueado 3)           |
| Falhas por área e conta | Carrinho: 9 em `checkout_bug_user`, 0 em `qa_user` |
| Instáveis               | 2, com o histórico de N de M                       |
| Defeitos novos          | links dos relatórios                               |
| Bloqueios               | o que impediu testar e por quê                     |

Regra de ouro: falha no `qa_user` é problema do teste ou do requisito, e não entra na contagem de defeitos até ser entendida.

## Integração contínua e relatórios

O pipeline do `gamebug-tests` sobe o GameBug do zero, roda as suítes e publica o relatório. Assim cada execução parte do mesmo estado, e ninguém depende da máquina de ninguém.

### Etapas do pipeline

1. Baixar o `gamebug-tests` e o repositório do GameBug.
2. No GameBug: `cp .env.example .env` e `docker compose up --build -d`.
3. Esperar `GET http://127.0.0.1:8180/api/health` responder 200.
4. No `gamebug-tests`: instalar as dependências e os navegadores que a ferramenta pede.
5. Rodar a suíte de API, depois a de interface (a de API é mais rápida e falha primeiro).
6. Publicar o relatório HTML e os registros das falhas (traces, vídeos, prints) como artefatos, mesmo quando falha.
7. Derrubar os containers (`docker compose down`).

### Exemplo (GitHub Actions)

O exemplo usa Playwright; com outra ferramenta, troque só os passos de instalação, execução e o caminho do relatório (no Cypress, por exemplo, `npx cypress run`).

```yaml
name: testes
on: [push, pull_request, workflow_dispatch]
jobs:
  testes:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/checkout@v4
        with:
          repository: <dono>/gamebug
          path: gamebug
          token: ${{ secrets.GAMEBUG_TOKEN }}
      - name: Subir o GameBug
        working-directory: gamebug
        run: |
          cp .env.example .env
          docker compose up --build -d
          for i in $(seq 1 60); do curl -fs http://127.0.0.1:8180/api/health && break; sleep 2; done
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npx playwright install --with-deps
      - run: npx playwright test
        env:
          BASE_URL: http://127.0.0.1:8180
          SENHA_TESTE: ${{ secrets.SENHA_TESTE }}
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: relatorio-testes
          path: playwright-report/
```

### O que o relatório precisa mostrar

- Resultado separado por suíte (API, interface, celular) e por usuário, para ver de cara o que só falha nos suspeitos.
- Trace e vídeo das falhas.
- Os testes instáveis marcados como tal.

### Como tratar as falhas esperadas

Os testes rodados com os usuários suspeitos vão falhar, e essa é a prova dos defeitos. Para o pipeline continuar útil:

- a suíte do `qa_user` precisa estar **sempre verde**; vermelho nela quebra o pipeline;
- os testes de suspeitos com defeito já reportado levam a marcação de falha esperada da ferramenta (`test.fail()` no Playwright, `xfail` no pytest) com o link do relatório; se um deles passar a passar, a ferramenta avisa, e o defeito pode ter sido corrigido. Se a ferramenta não tem essa marcação (o Cypress, por exemplo), separe esses testes numa suíte própria que não quebra o pipeline e confira o resultado a cada rodada;
- falha nova em suspeito que não tem anotação é defeito novo para investigar.

## Critérios de pronto e métricas

### Pronto, por fase

| Fase               | Está pronta quando                                                                                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conhecer o produto | Todas as páginas de `/docs` lidas; uma sessão exploratória registrada por área; dúvidas de requisito anotadas com a página e o trecho                                   |
| Casos manuais      | Todo critério de aceite de `/docs` tem ao menos um caso; todos passam com o `qa_user`; todos rodados com o suspeito da área                                             |
| Suíte de API       | Toda rota do Swagger tem ao menos um teste de sucesso e um de erro; as áreas de prioridade 1 e 2 têm as regras cobertas; contrato validado contra o `/api/openapi.json` |
| Suíte de interface | As jornadas de compra (cartão e Pix), aluguel, assinatura, cadastro e perfil passam de ponta a ponta, no desktop e no celular, com varredura de acessibilidade          |
| CI                 | Um push dispara tudo do zero, e o relatório sai publicado; a suíte do `qa_user` fica verde por 5 execuções seguidas                                                     |
| Resiliência e caos | Cada tipo de incidente tem teste de tela e de API; ao menos 3 seeds do `chaos_user` exploradas e registradas                                                            |
| Fechamento         | Relatório final entregue com as métricas abaixo e a recomendação                                                                                                        |

### Pronto, por teste automatizado

- passa com o `qa_user` 10 vezes seguidas, em paralelo com o resto;
- não usa espera fixa nem depende de outro teste;
- tem nome que diz a regra (“cupom MENOS20 abaixo de R$ 100,00 responde 422”);
- cita o requisito ou o critério de aceite que prova.

### Métricas

| Métrica                          | Como medir                                             | Para quê                 |
| -------------------------------- | ------------------------------------------------------ | ------------------------ |
| Cobertura de requisitos          | Critérios de aceite com caso ÷ total de critérios      | Saber o que falta testar |
| Cobertura de rotas               | Rotas do Swagger com teste ÷ total de rotas            | Achar buracos na API     |
| Defeitos por área e severidade   | Contagem dos relatórios abertos                        | Onde está o risco        |
| Taxa de instabilidade            | Testes que precisaram de repetição ÷ total, por rodada | Confiança na suíte       |
| Tempo da suíte                   | Duração no CI, separada por API e interface            | Manter o retorno rápido  |
| Defeitos achados só na automação | Contagem                                               | Mostrar o valor da suíte |

Não existe meta de “número de bugs”: o objetivo é cobrir os requisitos e provar cada defeito com o contraste do `qa_user`.

## Checklist para começar

- [ ] Subir o GameBug e abrir `http://127.0.0.1:8180` sem erro.
- [ ] Ler `/docs`, começando pelo guia de teste.
- [ ] Entrar com o `qa_user`, abrir “Minha sessão” e usar “Resetar dados de teste” uma vez.
- [ ] Fazer uma compra por cartão e uma por Pix e achar os dois pedidos em `/pedidos`.
- [ ] Criar uma conta em “Criar conta” e confirmá-la pela `/inbox`.
- [ ] Abrir o Swagger (`/api/docs`), clicar em “Authorize” e chamar `GET /api/auth/me`.
- [ ] Avançar o relógio 2 dias pelo Swagger e ver o aluguel de Noite sem Lua expirar na biblioteca.
- [ ] Disparar um incidente `fora_do_ar` de 30 s e ver o aviso de página inteira.
- [ ] Criar o repositório `gamebug-tests` com a ferramenta de testes de sua preferência e fazer o primeiro teste: login do `qa_user` pela API responde 200.
- [ ] Escrever o primeiro teste de tela: o catálogo mostra “40 jogos encontrados”.
- [ ] Fazer a primeira sessão exploratória, em Autenticação, com o `qa_user` e o `auth_bug_user`.
- [ ] Abrir o primeiro relatório de bug no modelo deste documento.
- [ ] Revisar este plano com o que aprendeu e anotar as dúvidas de requisito.
