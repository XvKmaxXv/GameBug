# GameBug — Site de Jogos para Treino de QA
## Documento de Design

- **Data:** 2026-11-28
- **Autor do pedido:** Matheus Peyerl (QA)
- **Nome do projeto:** **GameBug** (decidido pelo Matheus). Repositório e pasta: `gamebug`.
- **Status:** aprovado pelo Matheus em 2026-11-28.

## ⚠️ Leia antes de tudo: o que este projeto é

**O GameBug é um ambiente de treino para QA.** Ele não é uma loja de jogos de verdade. O site é **o meio**, o "alvo", onde o usuário (o Matheus, e no futuro outras pessoas) **pratica testes**: manuais, automatizados de interface (Playwright) e de API. Todo o resto do documento deve ser lido com isso em mente.

**Regras para quem constrói (inclusive o Claude Code):**

1. **Os bugs são intencionais.** Nunca "corrija" um bug do catálogo, nunca remova um bug por achar que é erro e nunca deixe o código mais "limpo" apagando um desvio proposital. Na dúvida, pergunte.
2. **O `qa_user` e a documentação oficial são a verdade.** O comportamento sem bugs precisa ser impecável, porque é o oráculo contra o qual os testes comparam.
3. **Este repositório não contém a suíte de treino.** Os testes de interface e de API que exercitam o produto são escritos pelo Matheus, num **repositório separado**: esse é o exercício dele. Aqui só entram **testes internos de construção** (testes de backend que garantem que o motor de bugs, a seed, o relógio, o isolamento e o comportamento do `qa_user` funcionam). Não escreva aqui uma suíte Playwright do produto.
4. **Facilitar o teste não é o objetivo; ser testável como um site real é.** Não adicione atalhos, IDs ou pistas além do que este documento define (ex.: `data-testid` só nas telas marcadas para isso; nada que denuncie bugs ativos).
5. **O propósito fica explícito no código.** O `README` abre explicando que é um ambiente de treino para QA, e o módulo de bugs tem um cabeçalho dizendo que os desvios são propositais e não devem ser corrigidos. *(Escolha do Claude)* Use um arquivo `CLAUDE.md` na raiz do repositório com estas regras, para que qualquer sessão do Claude Code as leia automaticamente.
6. **O propósito fica explícito no site.** *(Escolha do Claude)* Um aviso discreto e permanente (no rodapé e na tela de login): "Ambiente de treino para QA: jogos, pagamentos e dados fictícios. Não use dados reais." Isso é importante quando for publicado, para ninguém achar que é uma loja real nem digitar um cartão de verdade.
7. **Toda alteração é local ao projeto, nunca global** (pedido do Matheus). Tudo o que for instalado, configurado ou alterado fica **dentro da pasta do projeto** ou **no usuário local**, nunca no sistema inteiro. Na prática:
   - dependências só no `node_modules` do projeto (gerenciadas pelo pnpm do workspace); nada de `npm install -g`/`pnpm add -g`; ferramentas de linha de comando via `pnpm exec`/`npx` ou scripts do `package.json`; o pnpm é ativado pelo Corepack com a versão fixada no `package.json` (`packageManager`), sem instalação global;
   - configuração do Git só com `git config --local`, nunca `--global` ou `--system`;
   - nada de alterar arquivos fora do repositório (`~/.bashrc`, `~/.profile`, `/etc`, variáveis de ambiente do sistema, configurações globais do Claude Code em `~/.claude`); configurações do Claude Code para este projeto ficam em `.claude/` dentro do repositório;
   - nada de `sudo`; se algo parecer exigir instalação no sistema (ex.: Docker, Node), **pare e peça ao Matheus**, em vez de instalar;
   - serviços (banco etc.) rodam nos containers do Docker Compose do projeto, não instalados na máquina.

### Postura esperada de quem constrói: desenvolvedor sênior

Pedido do Matheus: quem constrói atua como **desenvolvedor sênior**, aplicando as **melhores práticas e ferramentas do mercado**. O site precisa ser **funcional e de qualidade profissional, inclusive nos bugs**.

- **"Funcional até nos bugs":** um bug plantado é uma *funcionalidade* do produto de treino. Ele precisa ser implementado com o mesmo cuidado do resto: isolado no módulo de bugs, ativado só pelo motor de bugs, determinístico, reproduzível, documentado no gabarito e coberto por teste interno que prova que ele aparece quando ativo e **some** quando inativo. Nada de bug "acidental", gambiarra ou `if` espalhado sem controle.
- **Código de produção:** tipagem forte, separação clara de camadas, nomes claros, tratamento de erro consistente, sem segredos no código, logs estruturados, migrações versionadas, configuração por ambiente.
- **Qualidade contínua:** lint, formatação e checagem de tipos automáticos; testes internos rodando no CI a cada mudança; commits pequenos e descritivos.
- **Segurança de mercado:** senhas com hash forte, tokens conforme a seção 5.7, validação de entrada no servidor, CORS e cabeçalhos de segurança configurados, limite de requisições.
- **Acessibilidade:** HTML semântico, roles e labels corretos (exceto onde um bug de acessibilidade for plantado de propósito).
- Quando houver mais de um jeito razoável, escolha o **padrão de mercado** e registre o porquê.

**Ferramentas recomendadas** *(escolha do Claude: o construtor pode trocar uma delas se justificar)*:

| Camada | Ferramentas |
|--|--------------------------|
| Frontend | React + **TypeScript**, Vite, React Router, TanStack Query (dados do servidor), React Hook Form + Zod (formulários e validação), biblioteca de componentes acessível (ex.: shadcn/ui sobre Radix), ESLint + Prettier |
| Backend | Node.js 22 LTS + **TypeScript**, **NestJS** (módulos, injeção de dependência, guards, WebSockets e Swagger nativos via `@nestjs/swagger`), **Prisma** (ORM e migrações), Zod (validação, schemas compartilhados com o frontend), Pino (logs estruturados), `@nestjs/throttler` (limite de requisições), Vitest + Supertest |
| Monorepo | **pnpm workspaces** (`apps/web`, `apps/api`, `packages/shared` com tipos e schemas Zod compartilhados) |
| Banco | **PostgreSQL 16** |
| Infra | Docker + Docker Compose, `.env` por ambiente, pre-commit |
| CI | **GitLab CI** (ferramenta que o Matheus já usa no dia a dia): lint, tipos, testes internos, build e checagem do `openapi.json` |

> **Como ler este documento:** o que está marcado como *(escolha do Claude)* foi decidido pelo assistente durante o design e pode ser revisto. O resto foi decidido pelo Matheus.

---

## 1. Intenção e porquê

O Matheus trabalha com QA (API e web), mas no trabalho atual não consegue se aprofundar em **automação de testes web**. Ele quer um site próprio, sob controle dele, para:

1. **Treinar automação web** (Playwright, na linguagem que o Matheus escolher) em uma aplicação "viva", com as mecânicas de interface encontradas no mercado.
2. **Treinar API** também, com menos peso.
3. **Medir a qualidade das próprias suítes**: o site tem bugs plantados que dependem do usuário logado, e o gabarito de cada sessão fica gravado no banco para conferir o que a suíte pegou e o que escapou.
4. Futuramente, **servir de portfólio**: ficar publicado para outras pessoas treinarem (como o SauceDemo, só que mais rico) e para mostrar o trabalho dele.

O domínio é um **site de jogos sob demanda** (compra, aluguel e assinatura), porque foge da loja e do banco de sempre e porque o Matheus gosta de jogos.

## 2. Objetivos, não objetivos e anti-objetivos

### Objetivos

- Plataforma de jogos fictícios com **três formas de acesso**: compra, aluguel e assinatura, que se cruzam entre si.
- **Usuários com comportamento diferente**: um usuário QA sem bugs, usuários com pacotes fixos de bugs e um usuário dinâmico (caos) com bugs sorteados a partir de uma seed.
- **Sessões gravadas no banco** (seed, bugs ativos, eventos), consultáveis via SQL e no painel admin.
- **Relógio de teste**: controle do tempo por sessão, para testar aluguel, assinatura e expiração de sessão.
- **Notificações em tempo real** e **eventos de incidente** (servidor fora do ar, queda parcial, manutenção, lentidão), para treinar resiliência.
- **Construção por etapas**, uma área de cada vez (seção 12).
- **Documentação oficial do produto** (regras de negócio e critérios de aceite), descrevendo **só o comportamento correto**, de onde se derivam os casos de teste.
- **Interface rica**: checkbox, combobox, radio, seletor de data, slider, tabelas, modais, toasts, hover, rolagem infinita etc.
- **Localizadores desiguais**: algumas telas com `data-testid`, outras sem nenhum.
- Roda **localmente com um comando** e fica **pronto para publicar** sem retrabalho.

### Não objetivos (por enquanto)

- **Placar e encerramento de sessão com pontuação**: ficam para uma fase futura (seção 8).
- Pagamento real, envio de e-mail real (existe só a caixa simulada), integração com lojas reais.
- Cartões de teste com resultados diferentes (aprovado, recusado, saldo insuficiente). Pode entrar depois.
- Jogos de verdade jogáveis (o "Jogar" é simulado).
- Escala para muitos usuários simultâneos.
- App mobile.
- Versão em inglês (pode vir depois).

### Anti-objetivos (coisas que fariam o projeto fracassar mesmo funcionando)

- **Bugs visíveis no navegador**: se o DevTools mostrar algo como "bugs ativos: cupom", o treino perde o sentido.
- **Bugs não reproduzíveis**: uma falha que não dá para repetir com a mesma seed frustra em vez de ensinar.
- **Bugs que vazam para o `qa_user`**: o usuário de referência precisa ser 100% confiável, senão não existe oráculo.
- **Documentação que contradiz o comportamento do `qa_user`**: os dois juntos são a verdade e precisam bater.
- **Site "tradicional"** com recarregamento de página a cada clique, que tiraria o desafio de automação web.
- **Marcas ou imagens reais de jogos**, que dariam problema na publicação.

## 3. Restrições

- **Stack:** **TypeScript de ponta a ponta**: frontend **React** (SPA) + backend **NestJS** + **PostgreSQL**. O Matheus decidiu por um site "vivo" (SPA) e depois delegou a escolha das tecnologias ("as melhores ferramentas do mercado, não me importo com a tecnologia"); a escolha concreta é do Claude (seção 4).
- Tudo sobe com **Docker Compose**; a configuração vem de variáveis de ambiente, com um `.env.example`.
- No começo roda só localmente, mas sem nada preso à máquina (sem caminhos absolutos, sem segredos no código).
- Os bugs são criados e mantidos por quem constrói (Claude Code), seguindo o `bugs/README.md`; não há exigência de linguagem para o Matheus.
- **Idioma: português (pt-BR)** na interface, na documentação e nos dados (decidido pelo Matheus). *(Escolha do Claude)* Os textos da interface ficam centralizados num arquivo de traduções, para uma versão em inglês ser possível no futuro sem reescrever as telas.

## 4. Abordagens consideradas

| Abordagem | Prós | Contras |
|---|---|---|
| **A) React (SPA) + NestJS + PostgreSQL, tudo em TypeScript** ✅ escolhida | A SPA tem comportamento assíncrono real (o forte do Playwright); uma linguagem só, com tipos e validações compartilhados entre frontend e backend; NestJS é padrão de mercado e já traz Swagger, guards de autenticação, WebSockets e limite de requisições | Mais estrutura inicial que um framework minimalista |
| A′) React (SPA) + FastAPI (Python) + PostgreSQL | Excelente Swagger automático; era a opção inicial por ser a linguagem do Matheus | Duas linguagens; sem compartilhamento de tipos; deixou de ter vantagem quando o Matheus delegou a tecnologia |
| B) Next.js full-stack | Uma base só e deploy fácil | Mistura renderização no servidor com a SPA e acopla a API ao frontend; a API como produto separado (com Swagger próprio) fica menos natural |
| C) Django com páginas renderizadas no servidor | Tudo em Python e o mais simples | Site "tradicional", que tira o desafio de automação web |

**Escolhida: A.** O Matheus escolheu o caminho de SPA ("site vivo, com as mecânicas de mercado") e, depois, delegou as ferramentas. Inicialmente o backend seria em Python (A′); com a delegação, o Claude escolheu TypeScript de ponta a ponta.

## 5. O produto

### 5.1 Catálogo

- *(Escolha do Claude)* **30 a 50 jogos fictícios**, com nome, gênero, plataforma, classificação indicativa, preço de compra, preço de aluguel por período, planos de assinatura que o incluem, nota média, data de lançamento, descrição e capa.
- **Capas geradas** (arte própria), nada de marcas reais.
- Os dados entram por um *seed* de banco determinístico (o mesmo catálogo em toda instalação).

### 5.2 Formas de acesso

- **Compra:** carrinho → cupom → checkout → pagamento simulado (cartão fictício com validação de formato, Pix simulado) → o jogo vai para a biblioteca permanentemente.
- **Aluguel:** escolha de período (ex.: 3, 7 ou 14 dias), data de expiração, renovação e bloqueio quando expira.
- **Assinatura:** planos (ex.: **Básico** e **Premium**), cada um libera um subconjunto do catálogo; com teste grátis, upgrade, downgrade e cancelamento (o acesso continua até o fim do período pago).
- **Cruzamentos entre as três formas** (é aqui que moram os bugs bons). A documentação oficial precisa definir, por exemplo:
  - alugar um jogo que já está no plano do usuário;
  - comprar um jogo que está alugado (há desconto proporcional? o aluguel é cancelado?);
  - fazer downgrade de plano com jogos do plano antigo na biblioteca;
  - um cupom que não acumula com promoção.

  As regras exatas ficam com o construtor, mas **precisam estar escritas na documentação oficial antes de serem implementadas**.

### 5.3 Telas (lista mínima)
1. Login e cadastro
2. Home (destaques, carrossel, promoções)
3. Catálogo com busca e filtros (gênero em checkboxes, plataforma em combobox, faixa de preço em slider, ordenação, rolagem infinita ou paginação)
4. Detalhe do jogo (galeria, avaliações, botões de comprar, alugar e "incluso no plano")
5. Carrinho e checkout (formulário com máscaras, radio de pagamento, seletor de data no aluguel)
6. Biblioteca do usuário (abas: comprados, alugados e do plano; "Jogar" simulado)
7. Assinatura (comparativo de planos, upgrade, downgrade, cancelar)
8. Perfil e configurações (dados, preferências com toggles, histórico em tabela)
9. Lista de desejos (reordenar arrastando, com drag-and-drop)
10. Recuperação de senha e confirmação de cadastro (seção 5.6)
11. Caixa de e-mail simulada (`/inbox`, seção 5.6)
12. Documentação oficial (`/docs`)
13. Painel admin (seção 10)

### 5.4 Componentes de interface que precisam aparecer em algum lugar
Checkbox, radio, combobox simples, combobox com busca/autocomplete, seletor de data, slider, toggle, tabelas com ordenação e paginação, modais, toasts que somem sozinhos, tooltips e menus com hover, abas, acordeão, carrossel, rolagem infinita, drag-and-drop, upload de arquivo (avatar), carregamentos assíncronos com spinner e skeleton. *(Escolha do Claude)* Também pelo menos um **iframe** e um componente com **Shadow DOM**, que são casos clássicos de dificuldade em automação.

### 5.5 Política de localizadores

- Cada tela é classificada como **"com `data-testid`"** ou **"sem nada"** (decidido pelo Matheus). A classificação fica registrada no código e no admin, **não** na documentação pública.
- As telas "sem nada" continuam acessíveis (roles, labels e textos corretos). O objetivo é treinar localizadores por role, label e texto, não deixar o site impossível de testar.
- *(Escolha do Claude)* Algumas telas têm classes CSS geradas ou instáveis, para punir localizadores frágeis.

### 5.6 Caixa de e-mail simulada (pedido do Matheus)

- O site **nunca envia e-mail de verdade**. Todo e-mail que ele "enviaria" cai numa **caixa de entrada simulada**, acessível em `/inbox` (interface própria, com cara de cliente de e-mail: lista, abrir mensagem, marcar como lida) e pela API.
- Fluxos que usam a caixa:
  - **Cadastro:** o novo usuário recebe um e-mail de confirmação com link e código de 6 dígitos; a conta só fica ativa depois de confirmar.
  - **Recuperação de senha:** "Esqueci minha senha" → e-mail com link e código, que expira após um tempo (usa o relógio de teste) → nova senha.
  - *(Escolha do Claude)* **Avisos do produto:** confirmação de pedido, aluguel perto de expirar, cobrança da assinatura, fim do teste grátis.
- A caixa é **por destinatário** e isolada como os demais dados de teste, para suítes paralelas não pegarem e-mail umas das outras.
- O objetivo de treino é o teste E2E que **atravessa duas "aplicações"**: o site e a caixa de e-mail (abrir a caixa, achar a mensagem, extrair o código ou link, voltar ao fluxo).
- Os e-mails e seus prazos estão descritos na documentação oficial; bugs podem afetá-los (ex.: código que expira cedo demais, link apontando para o lugar errado).

### 5.7 Autenticação

- Decidido pelo Matheus: o login funciona com **cookie e também com token**. A tela usa o cookie (o que permite reaproveitar sessão no Playwright com `storage_state`), e a API aceita o token no cabeçalho `Authorization: Bearer` (testes de API e botão "Authorize" do Swagger).
- *(Escolha do Claude)* Usuários criados pelo cadastro ficam **sem bugs**, como o `qa_user`.
- **Sessão com dois tokens** (o Matheus pediu algo "inteligente", sem deixar o usuário logado por 8 horas):
  - **Token de acesso curto: 15 minutos.** Vai em cada requisição. Quando expira, o site renova sozinho, sem o usuário perceber.
  - **Token de renovação**, em cookie protegido (`HttpOnly`), usado só para pedir um novo token de acesso (`POST /api/auth/refresh`). **Rotação:** a cada uso ele é trocado por um novo. Se um token de renovação antigo for reutilizado, a sessão inteira é derrubada (possível roubo).
  - **Inatividade: 30 minutos** sem uso → desloga.
  - **Duração máxima: 2 horas**, mesmo com uso contínuo → precisa logar de novo.
  - **Logout invalida tudo no servidor**, não só no navegador.
  - **Todos esses tempos seguem o relógio de teste** (seção 7.2), para dar para testar expiração e inatividade sem esperar.
  - Os valores ficam configuráveis por variável de ambiente.
- Casos de teste que isso abre: renovação no meio de um fluxo (o token expira durante o checkout e a compra conclui mesmo assim), 401 na API e renovação, token antigo inválido após logout, suítes longas que precisam lidar com renovação. Bugs possíveis no catálogo: logout que não invalida, renovação que falha de vez em quando, inatividade que não desloga.

### 5.8 Responsividade

- *(Escolha do Claude)* O site é responsivo (desktop, tablet e celular), para dar para testar com viewports de dispositivos móveis no Playwright. Algumas telas mudam de verdade no celular (ex.: menu vira "hambúrguer", filtros viram um painel lateral).

### 5.9 Notificações em tempo real

- O servidor **empurra** notificações para a tela, sem recarregar a página (via WebSocket ou Server-Sent Events; a escolha fica com o construtor). Elas aparecem como toast e ficam numa central de notificações (sino no topo).
- Uso principal: **avisar incidentes**, por exemplo "Manutenção programada em 5 minutos" (seção 5.10).
- *(Escolha do Claude)* Avisos do produto pelo mesmo canal: "Seu aluguel expira em 1 hora", "Jogo da sua lista de desejos entrou em promoção", "Seu teste grátis termina amanhã". Os horários seguem o relógio de teste.
- Objetivo de treino: esperar por algo que **o servidor manda** (e não pela resposta de um clique), que é uma fonte clássica de teste instável.

### 5.10 Eventos de incidente (pedido do Matheus)
Situações de falha que acontecem **durante** a sessão, simulando o que acontece em sites reais.

**Tipos de incidente:**

- **Servidor fora do ar** por X segundos: tudo responde 503.
- **Queda parcial:** só um serviço cai (ex.: pagamento indisponível, catálogo funcionando).
- **Manutenção programada:** aviso em tempo real → modo manutenção → volta ao normal.
- **Lentidão geral:** todas as respostas ficam mais lentas por um período.
- **Queda de conexão no meio de uma ação** (ex.: ao clicar em "Finalizar compra").

**O incidente em si não é bug.** A documentação oficial descreve o **comportamento correto** durante e depois de cada incidente: mensagem amigável, carrinho preservado, nenhuma cobrança duplicada, botão "tentar de novo", recuperação automática quando o serviço volta. **O bug é o site lidar mal** com o incidente (tela branca, carrinho perdido, compra duplicada, nunca se recuperar). O treino tem dois lados: testar a resiliência do site e deixar a suíte resiliente (distinguir "o site caiu" de "o site tem bug").

**Como acontecem** (decidido pelo Matheus: os dois jeitos):

- **Sob comando:** pela API de teste, ex.: `POST /api/test/incident` com `{"tipo": "pagamento_fora", "segundos": 30}`. Serve para treinar um cenário de propósito.
- **De surpresa:** em momentos sorteados, no `chaos_user` (determinístico pela seed, então reproduzível) e no usuário fixo `unstable_user`.

**Isolamento:** o incidente afeta **só a sessão** onde acontece. O servidor "finge" a queda para aquela sessão, para não quebrar suítes paralelas nem quem estiver usando o site publicado.

Os incidentes de cada sessão (tipo, início, fim) ficam gravados no banco junto com os bugs ativos.

## 6. Usuários e bugs

### 6.1 Usuários pré-cadastrados
A senha é comum a todos e aparece na tela de login, como no SauceDemo.

- `qa_user`: **sem bugs**. É a referência.
- **Usuários fixos**, cada um com um pacote fixo de bugs. Proposta inicial *(escolha do Claude; o construtor pode ajustar)*:
  - `checkout_bug_user`: bugs em carrinho, cupom e pagamento
  - `rental_bug_user`: bugs de datas e expiração de aluguel
  - `subscription_bug_user`: bugs de plano, upgrade e downgrade
  - `visual_bug_user`: imagens trocadas, layout quebrado, texto cortado
  - `slow_user`: lentidão e carregamentos demorados, que punem esperas fixas
  - `flaky_user`: falhas intermitentes (ex.: uma em cada três requisições falha), que testam retry e diagnóstico
  - `unstable_user`: sofre **incidentes de surpresa** (seção 5.10), sem bugs fixos
- `chaos_user`: **bugs sorteados a cada login**, a partir de uma seed.

### 6.2 Catálogo de bugs

- Cada bug tem: **código interno**, área, tipo (funcional, cálculo, visual, desempenho, intermitente, API, validação, acessibilidade), severidade, descrição e **sintoma** (uma frase pública do tipo "Carrinho: valor total incorreto"; cada bug tem um sintoma único, pensando no placar futuro).
- *(Escolha do Claude)* A meta inicial é de **cerca de 30 bugs** no total, distribuídos pelas áreas.
- Os bugs aparecem **tanto na interface quanto na API** (ex.: a API calcula o total errado e a tela mostra esse valor), e alguns **só na API** (ex.: status code errado, campo faltando no JSON).
- Os pacotes dos usuários fixos são só **combinações salvas** do catálogo.

### 6.3 Sorteio dinâmico (`chaos_user`)

- No login, o sistema gera uma **seed** e sorteia N bugs do catálogo de forma determinística: a mesma seed sempre gera os mesmos bugs.
- É possível **logar informando uma seed** (campo opcional no login ou parâmetro na API de login). Assim:
  - uma falha pode ser reproduzida exatamente;
  - uma suíte inteira pode usar a mesma seed em todos os logins e enfrentar o mesmo conjunto de bugs do começo ao fim.
- O comportamento intermitente também é determinístico pela seed, para dar para reproduzir.

### 6.4 Esconder os bugs (requisito forte)

- **A decisão sobre quais bugs estão ativos fica sempre no servidor.**
- Nenhum nome descritivo de bug chega ao navegador. Quando o frontend precisar de uma variação de comportamento (bug visual ou de interface), ela vem codificada de forma opaca e diferente a cada sessão.
- É uma proteção de "melhor esforço": alguém determinado pode até analisar o JavaScript, mas olhar a aba Network ou o localStorage **não pode** entregar o gabarito.

### 6.5 Isolamento

- *(Escolha do Claude)* **Os dados de teste são por sessão, não por conta.** Cada login recebe uma "caixa de areia" própria (carrinho, biblioteca, aluguéis, assinatura), que começa num estado inicial definido para aquele usuário. Assim, workers paralelos logados como `qa_user`, ou várias pessoas usando o site publicado, nunca se atropelam.
- O estado inicial de cada usuário é fixo e está documentado (ex.: `qa_user` começa com 2 jogos comprados e sem assinatura).
- É possível **resetar a caixa de areia** da sessão para o estado inicial, pela API e pela interface.

## 7. Sessões e relógio de teste

### 7.1 Sessão gravada

- Cada login de qualquer usuário cria uma **sessão** no banco, com: id, usuário, seed, bugs ativos, início, último acesso e eventos relevantes (incluindo quais áreas foram exercitadas).
- O Matheus consulta as tabelas diretamente via SQL ("quais bugs da seed X estavam ativos?", "quais áreas a minha suíte nunca exercita?"). O esquema fica documentado no admin.
- O gabarito de cada sessão aparece no painel admin.

### 7.2 Relógio de teste ("viajar no tempo")

- Cada sessão tem um **relógio próprio**. **Toda** a lógica de datas no backend (expiração de aluguel, teste grátis, renovação, fim de período da assinatura, promoções com prazo) lê esse relógio, nunca a hora do sistema diretamente.
- A API de teste permite **avançar** o relógio da sessão (ex.: `POST /api/test/clock/advance` com `{"dias": 8}`), consultar a hora atual da sessão e voltá-lo ao normal.
- Como a sessão é isolada, avançar o relógio de uma não afeta as outras.
- Fica documentado no guia como **ferramenta de teste**, não como parte do produto. O uso esperado é misturar API e interface no mesmo teste: a API prepara o cenário, a tela verifica o resultado.
- *(Escolha do Claude)* O relógio só anda para frente (com reset), para simplificar.
- Alguns bugs do catálogo podem depender do relógio (ex.: expirar um dia antes, fuso horário errado na virada do dia).

## 8. Fase futura: encerramento e placar

Fica **fora do escopo inicial**, mas o desenho atual não deve impedir que entre depois:

- **Execução (run):** um código que agrupa vários logins de uma mesma suíte, com seed e bugs compartilhados.
- **Encerramento:** pela interface (marcando sintomas) e pela API (`POST` com a lista de sintomas), retornando o resultado em JSON para o CI.
- **Pontuação:** +1 por bug encontrado, −1 por falso positivo; os bugs que escaparam são revelados, com a indicação de se a área foi exercitada ou não.

## 9. Documentação

- **Documentação oficial do produto** (pública, em `/docs` no site e em markdown no repositório): regras de negócio e critérios de aceite por funcionalidade, escritos como se viessem de um PO. Descreve **só o comportamento correto**. É a fonte de verdade, junto com o `qa_user`.
- **Documentação da API (Swagger/OpenAPI)**: pedido do Matheus. Detalhes na seção 9.1.
- **Guia de uso** (público): usuários disponíveis, senha, estado inicial de cada um, como usar seed, reset e relógio de teste.
- **Gabarito** (só no admin): catálogo de bugs, pacotes, classificação de localizadores por tela e esquema do banco.

### 9.1 Swagger: todas as rotas documentadas

- **Toda rota da API** aparece no Swagger, gerado pelo NestJS (`@nestjs/swagger`) e acessível em `/api/docs` (Swagger UI), `/api/redoc` e `/api/openapi.json`.
- Cada rota tem: descrição em português, modelos de requisição e resposta, **exemplos preenchidos**, todos os status codes possíveis (200, 201, 400, 401, 403, 404, 409, 422...) com o formato do erro, e indicação de quando exige autenticação.
- O Swagger descreve **o comportamento correto**, como a documentação oficial. Ele é o **contrato da API**: os bugs "só de API" (status errado, campo faltando, tipo errado) são justamente desvios desse contrato. Isso permite treinar **testes de contrato** (validar as respostas contra o `openapi.json`).
- As rotas ficam agrupadas por *tags*: Autenticação, Catálogo, Carrinho e Checkout, Aluguel, Assinatura, Biblioteca, Perfil, Lista de desejos, Caixa de e-mail, Notificações e **Ferramentas de teste** (reset da caixa de areia, relógio, incidentes).
- O botão "Authorize" do Swagger funciona com o token de login, para dar para testar as rotas autenticadas direto na página.
- *(Escolha do Claude)* As **rotas do admin não aparecem no Swagger público**, porque revelariam o gabarito. Ficam num Swagger separado (ex.: `/api/admin/docs`), acessível só com login de admin.
- *(Escolha do Claude)* O `openapi.json` é versionado no repositório e conferido no CI, para que nenhuma rota nova entre sem documentação.

### 9.2 Mapa inicial de rotas
Proposta *(escolha do Claude)* para guiar a construção. O construtor pode ajustar nomes e detalhes, mas tudo o que existir precisa estar no Swagger.

| Tag | Método e rota | Para quê |
|---|---|---|
| Autenticação | `POST /api/auth/login` | Login (aceita `seed` opcional); cria a sessão e devolve o token |
| Autenticação | `POST /api/auth/refresh` | Troca o token de renovação por um novo token de acesso (com rotação) |
| Autenticação | `POST /api/auth/logout` | Encerra o acesso e invalida os tokens no servidor |
| Autenticação | `POST /api/auth/register` | Cadastro de novo usuário |
| Autenticação | `GET /api/auth/me` | Dados do usuário e da sessão atual |
| Autenticação | `POST /api/auth/confirm` | Confirmar cadastro com código ou token do e-mail |
| Autenticação | `POST /api/auth/password/forgot` | Pedir recuperação de senha (gera e-mail) |
| Autenticação | `POST /api/auth/password/reset` | Definir nova senha com código ou token |
| Caixa de e-mail | `GET /api/inbox?to={email}` | Listar e-mails recebidos por um destinatário |
| Caixa de e-mail | `GET /api/inbox/{id}` | Ler um e-mail (assunto, corpo, links, código) |
| Caixa de e-mail | `DELETE /api/inbox?to={email}` | Limpar a caixa de um destinatário |
| Catálogo | `GET /api/games` | Lista com busca, filtros, ordenação e paginação |
| Catálogo | `GET /api/games/{id}` | Detalhe do jogo |
| Catálogo | `GET /api/games/{id}/reviews` | Avaliações |
| Catálogo | `POST /api/games/{id}/reviews` | Avaliar um jogo |
| Catálogo | `GET /api/genres`, `GET /api/platforms` | Opções dos filtros |
| Carrinho e Checkout | `GET /api/cart` | Ver o carrinho |
| Carrinho e Checkout | `POST /api/cart/items` | Adicionar item (compra ou aluguel com período) |
| Carrinho e Checkout | `PATCH /api/cart/items/{id}` / `DELETE /api/cart/items/{id}` | Alterar ou remover item |
| Carrinho e Checkout | `POST /api/cart/coupon` / `DELETE /api/cart/coupon` | Aplicar ou remover cupom |
| Carrinho e Checkout | `POST /api/checkout` | Finalizar com pagamento simulado |
| Carrinho e Checkout | `GET /api/orders`, `GET /api/orders/{id}` | Histórico de pedidos |
| Aluguel | `GET /api/rentals` | Aluguéis ativos e expirados |
| Aluguel | `POST /api/rentals/{id}/renew` | Renovar aluguel |
| Assinatura | `GET /api/plans` | Planos disponíveis |
| Assinatura | `GET /api/subscription` | Assinatura atual |
| Assinatura | `POST /api/subscription` | Assinar (com ou sem teste grátis) |
| Assinatura | `PATCH /api/subscription` | Upgrade ou downgrade |
| Assinatura | `DELETE /api/subscription` | Cancelar |
| Biblioteca | `GET /api/library` | Jogos acessíveis (comprados, alugados, do plano) |
| Biblioteca | `POST /api/library/{game_id}/play` | "Jogar" simulado (valida o acesso) |
| Perfil | `GET /api/profile` / `PATCH /api/profile` | Ver ou editar o perfil e as preferências |
| Perfil | `POST /api/profile/avatar` | Upload de avatar |
| Lista de desejos | `GET /api/wishlist` / `POST /api/wishlist` / `DELETE /api/wishlist/{game_id}` | Gerenciar a lista |
| Lista de desejos | `PUT /api/wishlist/order` | Reordenar (drag-and-drop) |
| Ferramentas de teste | `POST /api/test/reset` | Volta a caixa de areia da sessão ao estado inicial |
| Ferramentas de teste | `GET /api/test/clock` | Hora atual da sessão |
| Ferramentas de teste | `POST /api/test/clock/advance` | Avança o relógio (ex.: `{"dias": 8}`) |
| Ferramentas de teste | `POST /api/test/clock/reset` | Volta o relógio ao normal |
| Ferramentas de teste | `POST /api/test/incident` | Dispara um incidente na sessão (tipo e duração) |
| Ferramentas de teste | `DELETE /api/test/incident` | Encerra o incidente em andamento |
| Notificações | `GET /api/notifications` | Lista as notificações da sessão |
| Notificações | `POST /api/notifications/{id}/read` | Marca como lida |
| Notificações | canal em tempo real (ex.: `/api/notifications/stream`) | Notificações empurradas pelo servidor |
| Sistema | `GET /api/health` | Saúde da aplicação |
| Admin (Swagger separado) | `/api/admin/sessions`, `/api/admin/bugs`, `/api/admin/packs`, `/api/admin/users` | Sessões e gabarito, catálogo de bugs, pacotes, usuários |

## 10. Painel admin

- Acesso com um usuário `admin` próprio, separado dos usuários de teste.
- Histórico de sessões (filtrar por usuário e data, ver seed e bugs ativos de cada uma).
- Catálogo de bugs e pacotes.
- *(Escolha do Claude)* Criação e edição de **pacotes de bugs**, associados a novos usuários, para montar cenários.

## 11. Infra e entrega

- `docker compose up` sobe frontend, backend e banco, já com catálogo, usuários e bugs populados.
- Variáveis de ambiente para portas, URL da API, credenciais do banco, segredo de sessão e senha do admin.
- *(Escolha do Claude)* Uma variável para **ligar ou desligar o modo bug** globalmente, útil durante o desenvolvimento.
- *(Escolha do Claude)* O repositório do site é separado do repositório de testes do Matheus, porque o de testes é a outra metade do portfólio.
- **O código-fonte do site fica num repositório privado** (decidido pelo Matheus). Quando publicado, só o site rodando fica público. O que vai para o portfólio aberto é o site no ar e o repositório de testes. Assim, o gabarito nunca fica exposto.
- *(Escolha do Claude)* Mesmo com o repositório privado, o catálogo de bugs e a lógica de cada bug ficam **isolados numa pasta ou módulo próprio**, com o mínimo de pontos de contato no resto do código. Isso facilita criar e manter bugs, e deixa aberta a opção de um dia publicar o código separando o gabarito.
- *(Escolha do Claude)* **Treino às cegas:** o Matheus não precisa revisar a parte dos bugs. Ele descobre testando e confere no admin.
- *(Escolha do Claude)* **Para quando for publicado:** sessões e dados de teste antigos são apagados automaticamente depois de alguns dias; existe um limite de requisições por IP e sessão; a senha do admin e o segredo de sessão vêm obrigatoriamente de variáveis de ambiente (o site não sobe sem eles).

## 12. Construção por etapas, uma área de cada vez

Decidido pelo Matheus: o site **não** é entregue pronto de uma vez. Ele é construído **por áreas**, em etapas pequenas. Cada etapa entrega uma área completa e testável, e o Matheus pode começar a automatizar aquela área enquanto a próxima é construída.

**Regras que valem para toda etapa:**

- **Documentação primeiro:** as regras de negócio e os critérios de aceite da área são escritos na documentação oficial **antes** do código.
- A área sai com: telas, rotas no Swagger, comportamento correto para o `qa_user` e os **bugs da área** no catálogo, ligados aos usuários fixos e disponíveis para o `chaos_user`.
- **Critério de pronto:** o `qa_user` funciona 100% conforme a documentação; cada bug da área é reproduzível pelo usuário ou seed correspondente; o Swagger cobre todas as rotas novas; `docker compose up` continua subindo tudo do zero.
- Cada etapa só começa depois que a anterior estiver pronta e aprovada pelo Matheus.
- Cada etapa terá seu próprio plano de implementação, entregue ao Claude Code junto com este documento.

**Etapas** *(divisão proposta pelo Claude; o Matheus pode reordenar)*:

| # | Área | O que entra |
|--|--------|-------------------------------|
| 0 | **Fundação** (sem funcionalidade de produto) | Repositório, Docker Compose, banco e migrações, esqueleto do backend e do frontend, Swagger, `/api/health`, motor de bugs (catálogo, pacotes, seed, esconderijo), sessão gravada, caixa de areia, relógio de teste, layout base do site e página `/docs` vazia |
| 1 | **Autenticação** | Login, logout, tokens (acesso, renovação com rotação, inatividade, duração máxima), usuários pré-cadastrados, cadastro, caixa de e-mail simulada, confirmação de cadastro, recuperação de senha, `/api/auth/me`, primeiros bugs (login e sessão) |
| 2 | **Catálogo** | Jogos fictícios e capas, listagem com busca, filtros (checkbox, combobox, slider), ordenação, rolagem infinita/paginação, detalhe do jogo, avaliações, bugs do catálogo |
| 3 | **Carrinho e compra** | Carrinho, cupons e promoções, checkout com formulário e pagamento simulado, pedidos, biblioteca (só os comprados), bugs de compra |
| 4 | **Aluguel** | Períodos, expiração (usando o relógio), renovação, bloqueio, aluguéis na biblioteca, bugs de aluguel |
| 5 | **Assinatura** | Planos, teste grátis, upgrade, downgrade, cancelamento, cruzamentos com compra e aluguel, bugs de assinatura |
| 6 | **Área do usuário** | Biblioteca completa (abas, "Jogar"), perfil e preferências, avatar, lista de desejos com drag-and-drop, iframe e Shadow DOM, responsividade |
| 7 | **Tempo real e incidentes** | Notificações em tempo real, eventos de incidente (sob comando e de surpresa), `unstable_user`, comportamento correto do site durante quedas, bugs de resiliência |
| 8 | **Admin e caos completo** | Painel admin (sessões e gabarito, catálogo, pacotes, usuários), `chaos_user` com o catálogo completo (~30 bugs), Swagger do admin |
| 9 | **Pronto para portfólio** | Guia público, polimento, proteções de publicação, checklist de deploy |
| 10 | **Placar** (futuro) | Seção 8 |

A ordem segue a dependência natural: sem login não há carrinho, sem catálogo não há o que comprar, e aluguel e assinatura dependem da compra e da biblioteca.

## 13. Deixado para o construtor

- Bibliotecas específicas (roteamento, estado, UI kit, ORM, migrações).
- Regras exatas de negócio (valores, prazos, descontos), desde que **escritas na documentação antes de implementar**.
- Lista concreta dos ~30 bugs, respeitando a distribuição por tipo e área.
- Desenho visual do site.
- Esquema do banco.
- Forma exata de codificar de maneira opaca as variações de comportamento no frontend.
- Valor de N (quantos bugs o `chaos_user` sorteia).
