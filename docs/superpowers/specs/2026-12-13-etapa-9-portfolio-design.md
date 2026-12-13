# Etapa 9: pronto para portfólio (design)

Base: design geral (`2026-11-28-site-jogos-qa-design.md`, seções 9, 11 e 12). Etapas 0 a 8 estão na `main` (d3481a0).

## 1. Intenção

O GameBug vai virar portfólio público: um site no ar onde qualquer pessoa treina QA, parecido com o SauceDemo, só que mais rico. Hoje o Matheus roda o site só no Docker local e ainda não tem servidor. A etapa deixa o projeto **pronto para publicar sem retrabalho**: protegido contra uso pesado, com um modo de publicação testável localmente e com um passo a passo que um leigo consegue seguir. Ela também polia o que um visitante vê, incluindo o menu novo, escolhido pelo Matheus.

**Sucesso:** no dia em que o Matheus contratar um servidor, ele segue `docs/deploy.md` e o site sobe com HTTPS, sem mexer em código. Enquanto isso, `docker compose up` local continua idêntico.

## 2. Objetivos

1. **Proteções de publicação** (seção 4).
2. **Modo publicação** com HTTPS automático, que roda também localmente (seção 5).
3. **Checklist de deploy** em `docs/deploy.md` (seção 6).
4. **Guia público** revisado (seção 7).
5. **Menu novo**, na opção A escolhida pelo Matheus (seção 8).
6. **Polimento** das pendências visíveis ao público e das de segurança (seção 9).

## 3. Não objetivos e antiobjetivos

- **Não** publicar de verdade, contratar servidor nem comprar domínio. Isso fica com o Matheus.
- **Não** fazer CI/CD nem deploy automático. Atualizar o servidor é um comando manual, documentado.
- **Não** mexer em bugs do catálogo. Nenhum bug é removido nem muda de comportamento (CLAUDE.md, regra 1).
- **Antiobjetivo:** o limite de requisições barrar a suíte paralela do Matheus. Localmente ele fica **desligado** por padrão. No servidor, o limite é alto o bastante para algumas suítes Playwright paralelas.
- **Antiobjetivo:** o modo publicação exigir um fluxo local diferente. O `docker-compose.yml` atual e o `.env.example` continuam valendo como hoje.
- **Antiobjetivo:** a limpeza apagar a sessão de alguém que está treinando. Ela só apaga o que está inativo há dias.

## 4. Proteções de publicação

### 4.1 Limpeza de sessões antigas

- Sessões de teste (`test_sessions`) cuja **última atividade em hora real** (`last_seen_at`) passou de **7 dias** são apagadas, com tudo o que pende delas: carrinho, pedidos, biblioteca, aluguéis, assinatura, perfil, avatar, lista de desejos, notificações, incidentes, eventos e tokens de renovação.
- A tarefa roda no mesmo agendador do `CleanupService`: na subida e a cada hora, fora do `APP_ENV=test`, sempre em hora real e nunca no relógio da sessão.
- **Contas cadastradas ativas não são apagadas.** Elas são poucas e pequenas, e alguém pode voltar meses depois. Quando a sessão de uma conta é apagada, a conta continua e o próximo login cria uma sessão nova. *(Escolha do Claude.)*
- Usuários e pacotes próprios do admin não são apagados.
- O admin deixa de listar as sessões apagadas. Isso é esperado.
- Se alguma relação com `test_sessions` não apagar em cascata, o construtor resolve: migração com `onDelete: Cascade` ou remoção explícita na mesma transação.
- O prazo de 7 dias fica numa constante, como os 7 dias das contas pendentes, e não vira variável de ambiente.

### 4.2 Limite de requisições por IP

- Usa `@nestjs/throttler`, que já está previsto no CLAUDE.md. O contador fica em memória, porque há uma instância só.
- Duas variáveis novas:
  - `RATE_LIMIT_PER_MINUTE`: requisições gerais por IP por minuto. O padrão é `0`, que significa desligado.
  - `RATE_LIMIT_LOGIN_PER_MINUTE`: tentativas de login, cadastro, reenvio de código e recuperação de senha por IP por minuto. O padrão também é `0`.
- No `.env.production.example`, os valores são **1200** gerais e **120** de login. São cerca de 20 requisições por segundo por IP: cabem várias suítes paralelas atrás do mesmo IP e ainda barram o abuso. *(Escolha do Claude; o construtor pode ajustar com base em uma medição de quantas requisições um teste típico faz.)*
- Ficam **fora do limite**:
  - `GET /api/health`;
  - o painel admin, que já tem o próprio bloqueio de login;
  - as conexões de tempo real já abertas. A abertura conta como 1 requisição.
- Quem passa do limite recebe **429** em Problem Details, com `detail` em pt-BR e o cabeçalho `Retry-After` em segundos.
- No Swagger, cada rota limitada documenta o 429 de forma genérica: "limite de requisições do site publicado". Isso faz parte do contrato.
- **Interação com bugs:** o 429 do limite não pode ser confundido com um bug. Se algum bug do catálogo já usa 429, o construtor garante que o limite desligado não muda nada, e o gabarito continua igual.
- O limite é **desligado com 0**. Com ele desligado, nenhum teste interno existente muda.

### 4.3 IP real atrás do proxy

- A API passa a confiar no proxy por um número de saltos configurável: `TRUST_PROXY_HOPS`, com padrão `1` (o nginx do `web`).
- O modo publicação usa `2` (Caddy → nginx → API).
- Com isso, `req.ip` é o visitante. Isso resolve dois problemas:
  - o bloqueio do login admin, que hoje é compartilhado por todos (pendência da Etapa 8);
  - o limite por IP.
- `req.secure` passa a ser decidido pelo Express a partir do `X-Forwarded-Proto` **só de proxies confiáveis**. O `isHttps` do cookie admin e o `public-origin` deixam de ler o cabeçalho cru do cliente.
- No modo publicação, o nginx do `web` repassa o `X-Forwarded-Proto` recebido do Caddy, em vez de sobrescrever com `$scheme`, que é `http`. Localmente, sem Caddy, ele continua `$scheme`. O construtor escolhe a forma, por exemplo um `map` no nginx ou uma configuração por variável no contêiner.
- Os links dos e-mails da caixa simulada precisam sair com `https://<domínio>` no modo publicação. Isso é verificado no teste local do modo publicação.

### 4.4 Outros endurecimentos (pendências da Etapa 8)

- O Set em memória sem limite do admin ganha limite e limpeza: as tentativas antigas saem da janela.
- `logger.error` deixa de receber o objeto de erro cru. Ele recebe a mensagem e o stack, sem dados da requisição.

## 5. Modo publicação

O Matheus ainda não tem servidor e quer poder migrar depois. A escolha do Claude é **uma VPS Linux com Docker**, porque o site já sobe inteiro com um comando. Uma plataforma gerenciada (Render, Railway, Fly) separaria o banco num serviço pago à parte e exigiria refazer a configuração.

- **`docker-compose.prod.yml`**, um arquivo extra usado junto com o atual: `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build`. Ele faz o seguinte:
  - acrescenta um serviço **Caddy** (imagem oficial), que expõe 80 e 443, tira o certificado HTTPS sozinho para `DOMAIN` e faz proxy para o `web`;
  - deixa de publicar a porta do `web` para fora;
  - força `APP_ENV=production` na API;
  - liga o limite (pelas variáveis do `.env`) e define `TRUST_PROXY_HOPS=2`;
  - limita o tamanho dos logs do Docker (`json-file` com `max-size` e `max-file`);
  - guarda os volumes do Caddy (certificados);
  - mantém o banco sem porta exposta, como já é hoje.
- **`.env.production.example`**, com:
  - `DOMAIN` e e-mail para o certificado, opcional;
  - senhas e segredo marcados com `TROQUE`;
  - a instrução de gerar a `SECRET_KEY` com um comando (`openssl rand -hex 32`);
  - os limites ligados.
- A API **recusa subir** em produção com valores de exemplo. Isso já existe para `SECRET_KEY` e `ADMIN_PASSWORD`. Passa a valer também para `POSTGRES_PASSWORD`/`DATABASE_URL` com a senha padrão `gamebug`. Essa checagem fica na API, na validação do `env.ts`, e olha a senha dentro da `DATABASE_URL`.
- **Teste local:** com `DOMAIN=localhost`, o Caddy usa um certificado próprio. O modo publicação sobe no PC do Matheus em `https://localhost`, com aviso de certificado no navegador, e prova que funciona antes de existir servidor. `scripts/smoke.sh` ganha um modo, ou um script irmão, que confere esse caminho: health, página inicial, login do `qa_user`, 429 depois do limite e cookie admin `Secure`.
- **Backup:**
  - `scripts/backup.sh` gera um `pg_dump` compactado e datado numa pasta `backups/`, que fica fora do Git;
  - `scripts/restore.sh` restaura um dump.
  - Os dois funcionam igual local e no servidor.

## 6. Checklist de deploy (`docs/deploy.md`)

Escrito para quem não é desenvolvedor, em passos numerados, com os comandos prontos para copiar:

1. **Escolher e contratar a VPS.** Recomendação: um servidor Linux pequeno (2 vCPU, 4 GB de RAM, Ubuntu LTS). A Hetzner é a opção mais barata citada; DigitalOcean e Contabo são alternativas. Ter um preço aproximado e a data da consulta.
2. **Domínio.** Comprar um domínio barato, ou usar um subdomínio gratuito como alternativa. Apontar o registro A para o IP da VPS.
3. **Preparar o servidor:**
   - criar um usuário sem root;
   - configurar a chave SSH;
   - abrir no firewall só as portas 22, 80 e 443;
   - instalar o Docker pela documentação oficial;
   - ativar as atualizações de segurança automáticas.
4. **Trazer o código.** O repositório é privado. Usar uma deploy key só leitura do GitHub e clonar.
5. **Configurar:**
   - copiar `.env.production.example` para `.env`;
   - gerar a `SECRET_KEY`;
   - escolher as senhas;
   - preencher `DOMAIN`.
6. **Subir** com o comando do modo publicação e conferir a lista "está no ar?": HTTPS válido, `/api/health`, login do `qa_user`, Swagger e painel admin.
7. **Atualizar depois de uma nova versão:** `git pull` e o mesmo comando. Explicar que as migrações rodam sozinhas.
8. **Backup:**
   - rodar `scripts/backup.sh`;
   - sugestão de agendar no cron do usuário do servidor;
   - copiar os backups para fora do servidor.
9. **Se algo der errado:**
   - ver os logs (`docker compose logs`);
   - reiniciar;
   - voltar um backup;
   - o que fazer se o certificado falhar, como DNS ainda não propagado.
10. **Segurança do dia a dia:**
    - nunca usar o `.env` de exemplo;
    - trocar a senha do admin;
    - o gabarito fica só no admin, porque o repositório é privado.

O README ganha uma seção curta "Publicar" com link para `docs/deploy.md`.

## 7. Guia público

- Revisar `docs/produto/90-guia-de-teste.md`: tirar as menções "(a partir da Etapa N)", que agora estão todas prontas, e conferir se cada usuário, ferramenta e rota citada existe e se comporta como escrito.
- Nova seção **"No site publicado"**:
  - as sessões e os dados de teste somem depois de 7 dias sem uso;
  - existe um limite de requisições por IP, com o 429 e o `Retry-After`, e o guia diz o que fazer numa suíte grande;
  - o site é compartilhado, então os dados de cadastro não são privados: usar e-mails fictícios;
  - rodando localmente, não há limite.
- O guia continua descrevendo só as ferramentas de teste. Nenhuma pista de bugs.

## 8. Menu novo (opção A, escolhida pelo Matheus)

```
◆ GameBug  Início  Jogos  Biblioteca  Assinatura  Documentação        🔔² 🛒¹  (A)▾
                                                                       ┌───────────────┐
                                                                       │ Ana Souza     │
                                                                       │ qa_user       │
                                                                       ├───────────────┤
                                                                       │ Perfil        │
                                                                       │ Pedidos       │
                                                                       │ Lista de desejos
                                                                       │ Minha sessão  │
                                                                       ├───────────────┤
                                                                       │ Sair          │
                                                                       └───────────────┘
```

- **Barra (logado):**
  - à esquerda, o logo e os links principais: Início, Jogos, Biblioteca, Assinatura e Documentação;
  - a Biblioteca sai da área da conta e vai para a barra;
  - à direita, o sino e o carrinho como ícones com contador, e o botão do avatar, que abre o menu da conta.
- **Sem login:** Início, Jogos, Assinatura e Documentação, mais o botão "Entrar". A Biblioteca não aparece sem login, como hoje, porque ela exige login.
- **Menu da conta:**
  - no cabeçalho, o nome de exibição e o usuário;
  - os itens Perfil, Pedidos, Lista de desejos e Minha sessão;
  - um separador e depois Sair.
  - É feito com o DropdownMenu do shadcn/Radix: botão com `aria-haspopup`, `role="menu"`/`menuitem`, teclado (setas, Esc, Enter) e foco de volta ao botão ao fechar.
- **Celular:** o botão de gaveta continua. A gaveta mostra os links principais e, abaixo, os itens da conta com o nome, sem submenu. O `aria-controls` só aponta para o id quando a gaveta está aberta (pendência da Etapa 8).
- **Localizadores:** os `data-testid` atuais do cabeçalho continuam nos mesmos destinos: `header-entrar`, `header-usuario`, `header-perfil`, `header-lista-desejos`, `header-minha-sessao`, `header-pedidos`, `header-biblioteca` e `header-sair`. O botão do avatar ganha `header-menu-conta`. A política de localizadores (`locator-policy`) é atualizada se algum teste interno dela olhar o cabeçalho.
- **Bugs:** o sino e o carrinho continuam os mesmos componentes (`Bell`, `CartBadge`). Qualquer bug ligado a eles ou ao cabeçalho continua funcionando, e o construtor confere no catálogo.
- Visual: o mesmo tema escuro e o violeta atual. O item ativo da barra fica destacado.
- **Aviso ao Matheus no fim da etapa:** testes da suíte dele que clicam em Perfil, Pedidos, Lista de desejos, Minha sessão ou Sair agora precisam abrir o menu da conta antes.

## 9. Polimento

**Obrigatório** (visível ao público ou de segurança):

- Abrir `/login` sem sessão não pode ir para `/login?expirou=1`. O aviso de "sessão expirou" só aparece quando havia sessão e ela expirou (`AuthProvider`).
- As pendências de segurança das seções 4.3 e 4.4.
- `no-store` e cabeçalhos de segurança básicos no nginx, no `web`:
  - `X-Content-Type-Options: nosniff`;
  - `Referrer-Policy`;
  - `X-Frame-Options` ou `frame-ancestors`, sem quebrar o iframe do próprio site da Etapa 6.
  - Também conferir que o modo publicação não expõe nada de desenvolvimento, como mapas de código no bundle.
- O `aria-controls` do menu do celular.

**Se for barato** (o construtor decide, uma task no fim, sem passar de um dia de trabalho): as pendências das Etapas 0 a 8 que não mudam comportamento de produto. Exemplos:
- `Content-Type` em POST sem corpo;
- `Headers` perdidos no spread do `admin/api.ts`;
- o foco não voltar depois de excluir no admin;
- o erro de exclusão que some se o formulário abrir no meio;
- `area`, `tipo` e `severidade` como enums;
- o `admin-packs.controller` com find não nulo;
- os testes que faltam: 75 bugs (422) e exatamente 74 (201), logout fechando as docs, teste unitário do meio-dia.

O que ficar de fora continua nas memórias de pendências.

## 10. Abordagens consideradas

| Abordagem | Prós | Contras |
| --- | --- | --- |
| **VPS com Docker e Caddy (escolhida)** | Reusa o compose atual; HTTPS automático; custo baixo e fixo; migra copiando a pasta | O Matheus cuida do servidor (atualizações e backup) |
| Plataforma gerenciada (Render, Railway, Fly) | Menos manutenção de servidor | Banco à parte e pago; reconfiguração; WebSocket e limites variam por plano |
| nginx com certbot em vez de Caddy | Uma peça a menos | Renovação de certificado manual ou cron; mais passos para um leigo |

Limite de requisições: no `@nestjs/throttler`, e não no nginx `limit_req`. Assim ele responde 429 em Problem Details, documentado no Swagger, e entra nos testes internos. *(Escolha do Claude.)*

## 11. Critério de pronto

- O `docker compose up --build` local sobe igual a antes, sem limite e com o menu novo.
- O modo publicação sobe localmente com `DOMAIN=localhost` e passa o smoke dele.
- Os testes internos cobrem:
  - a limpeza das sessões: apaga a sessão com mais de 7 dias, inclusive os dados dependentes, e não apaga a sessão recente nem a conta;
  - o 429 com `Retry-After` quando o limite está ligado, e nenhum efeito com 0;
  - `TRUST_PROXY_HOPS`: o IP certo e um `X-Forwarded-Proto` falso do cliente ignorado;
  - a recusa da senha padrão do banco em produção;
  - o menu: abrir, navegar pelo teclado e Sair;
  - `/login` sem sessão.
- O OpenAPI foi exportado e conferido (`openapi:check`).
- Lint, typecheck e todos os testes passam.
- O `docs/deploy.md` foi revisado lendo como leigo.

## 12. Deixado para o construtor

- A forma do repasse do `X-Forwarded-Proto` no nginx do modo publicação.
- Os valores finais do limite, depois de medir uma suíte típica.
- Como o smoke do modo publicação é organizado.
- O texto exato das páginas novas.
- A seleção das pendências "se for barato".

## 13. Respostas da revisão do construtor

- **A limpeza não tira nada de quem volta.** Cada login já cria uma caixa de areia nova (`docs/produto/01-autenticacao.md`). Uma sessão inativa há 7 dias já expirou, pela duração máxima de 2 h, e os dados dela não voltam em nenhum login. Por isso a limpeza apaga as sessões antigas também das contas cadastradas, e só a conta fica.
- **Só a API conta para o limite.** Os arquivos estáticos são servidos pelo nginx e não contam. *(Escolha do Claude.)*
- **As rotas de login contam nos dois limites:** no geral e no de login. São dois throttlers nomeados, e o primeiro que estourar responde 429. *(Escolha do Claude.)*
- **O 429 entra no Swagger de uma vez só,** no próprio documento, em todas as rotas limitadas, e não rota a rota. Ficam de fora o health e o admin. *(Escolha do Claude.)*
- **"Documentação" já existe na barra** (`/docs`). Ela não muda de destino.
- **`TRUST_PROXY_HOPS=1` localmente é aceitável.** A porta da API não é publicada no compose, então só o nginx fala com ela.
- **O guia não tem cópia separada.** A página `/docs` do site lê os mesmos arquivos de `docs/produto/` (`apps/web/src/docs/content.ts`), então editar o markdown atualiza o site.
