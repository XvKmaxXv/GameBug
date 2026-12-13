# Guia de teste

Existe um painel do dono do site; ele não faz parte do treino.

Este guia explica as **ferramentas de teste** do GameBug: os usuários disponíveis, a seed, os relógios de teste e o reset. Elas não fazem parte do produto; existem para você montar cenários e testar sem esperar.

## Usuários de teste

Todos usam a mesma senha: **`gamebug123`**.

| Usuário                 | Para que serve                                                                      |
| ----------------------- | ----------------------------------------------------------------------------------- |
| `qa_user`               | **Referência, sem bugs.** Sempre se comporta conforme a documentação                |
| `auth_bug_user`         | Bugs de login e sessão                                                              |
| `checkout_bug_user`     | Bugs de carrinho, cupom, checkout e pedidos                                         |
| `rental_bug_user`       | Bugs de aluguel: datas, vencimento, calendário, renovação e "Jogar"                 |
| `subscription_bug_user` | Bugs de assinatura: planos, cobrança, upgrade, downgrade, cancelamento              |
| `profile_bug_user`      | Bugs da área do usuário: perfil, avatar, histórico, lista de desejos e tela do jogo |
| `resilience_bug_user`   | Bugs de resiliência: notificações e incidentes                                      |
| `visual_bug_user`       | Bugs visuais (no catálogo)                                                          |
| `slow_user`             | Lentidão e carregamentos demorados (no catálogo)                                    |
| `flaky_user`            | Falhas intermitentes (no catálogo)                                                  |
| `unstable_user`         | Incidentes de surpresa, com seed                                                    |
| `chaos_user`            | Bugs sorteados a cada login, a partir de uma seed                                   |

- Usuários de teste entram pelo nome de usuário e não têm e-mail.
- Vários testes podem usar o mesmo usuário ao mesmo tempo: cada login tem a sua própria sessão.
- **Sem login não há bugs:** um visitante navegando no catálogo sem entrar sempre vê o comportamento correto. Os bugs só aparecem para quem entrou com um usuário que os tem.

## Contas do cadastro

- Contas criadas em **"Criar conta"** não têm bugs, como o `qa_user`.
- **Exceção:** contas com e-mail terminado em **`@auth-bug.test`** (ex.: `ana@auth-bug.test`) têm os bugs de login, sessão, cadastro e recuperação de senha. Use-as para treinar esses fluxos com bugs.
- Use um **e-mail único** por teste, como `qa+<algo-único>@exemplo.test`: a caixa de e-mail é por destinatário, e os e-mails do pedido vão para o e-mail digitado no checkout.

## Seed do `chaos_user` e do `unstable_user`

- A cada login, o `chaos_user` recebe um conjunto de bugs sorteado a partir de uma **seed**. O `unstable_user` também aceita seed: ela sorteia a agenda dos incidentes de surpresa (veja "Incidentes").
- Informe a seed no login (campo **"Seed (só chaos_user e unstable_user)"** em "Opções de teste", ou `seed` na API) para repetir exatamente o mesmo conjunto. Sem seed, o site gera uma, que aparece em `GET /api/auth/me`.

> A seed vale para uma **versão do catálogo de bugs**. Quando o catálogo ganha bugs novos, a mesma seed passa a sortear outro conjunto, e as seeds anotadas (inclusive as deste guia) deixam de repetir o cenário antigo. Hoje o sorteio do `chaos_user` escolhe entre **74 bugs**. Para repetir um cenário, anote também a versão do site em que ele foi gravado.

## Área do usuário

Regras em [Área do usuário](08-area-do-usuario). Atalhos para testar:

- **Passar de 10 linhas no histórico:** o usuário de teste começa com 3 linhas (`GB-0001` a `GB-0003`). Adicione **8 adições** à lista de desejos (8 jogos diferentes, que você não comprou) e o histórico fica com 11 linhas: a página 2 tem 1 linha.
- **Arquivos para o avatar** (prepare antes, fora do site):
  - uma imagem pequena válida (PNG, JPEG ou WebP de poucos KB);
  - uma imagem **acima de 1 MB** (e abaixo de 10 MB), para o erro "A imagem deve ter no máximo 1 MB.";
  - um arquivo **acima de 10 MB**, para o 413 "O arquivo passa do limite de envio (10 MB).";
  - um **texto renomeado para `.png`**, para o erro "Envie uma imagem PNG, JPEG ou WebP." (a API olha o conteúdo, não a extensão).
- O reset apaga perfil editado, foto e lista de desejos.

## Notificações e incidentes

Regras em [Notificações e incidentes](09-notificacoes-e-incidentes). Atalhos para testar:

### Disparar, consultar, encerrar e cancelar incidentes

Todas as rotas abaixo exigem login e **nunca** são afetadas por incidente: dá sempre para encerrar uma queda. Sob comando, qualquer sessão pode ter incidente (inclusive o `qa_user`).

Nos exemplos, `$TOKEN` é o `access_token` devolvido por `POST /api/auth/login`, enviado como `Authorization: Bearer $TOKEN`.

```bash
# Disparar (201). Tipos: fora_do_ar, pagamento_fora, manutencao, lentidao, queda_conexao
curl -X POST http://localhost:8180/api/test/incident   -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json"   -d '{ "tipo": "fora_do_ar", "segundos": 20 }'

# Manutenção com 10 s de aviso e 40 s de duração
curl -X POST http://localhost:8180/api/test/incident   -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json"   -d '{ "tipo": "manutencao", "aviso_segundos": 10, "segundos": 40 }'

# Lentidão de 5 s por resposta, durante 60 s
curl -X POST http://localhost:8180/api/test/incident   -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json"   -d '{ "tipo": "lentidao", "atraso_ms": 5000, "segundos": 60 }'

# Ver o incidente atual e as surpresas agendadas
curl http://localhost:8180/api/test/incident -H "Authorization: Bearer $TOKEN"

# Encerrar o incidente em andamento (204)
curl -X DELETE http://localhost:8180/api/test/incident -H "Authorization: Bearer $TOKEN"

# Cancelar as surpresas futuras (204)
curl -X DELETE http://localhost:8180/api/test/incident/surpresas -H "Authorization: Bearer $TOKEN"
```

- Limites: `segundos` de 1 a 600 (padrão 30), `aviso_segundos` de 0 a 300 (padrão 30, só manutenção), `atraso_ms` de 500 a 10000 (padrão 3000, só lentidão). Fora disso, ou com um campo que não vale para o tipo: **422**.
- Já há um incidente em andamento: **409**.
- Os incidentes duram **hora real**: avançar o relógio de teste não os encerra.
- `POST /api/test/reset` e `POST /api/test/clock/reset` **não** encerram incidentes nem cancelam surpresas.
- **Queda de conexão:** dispare `queda_conexao` e faça uma ação que altera dados (por exemplo, o checkout). O servidor processa, mas a resposta nunca chega (erro de rede). Repetir o checkout com a mesma `Idempotency-Key` devolve o mesmo pedido, com 200.
- **Pagamento fora:** só as rotas de pagamento respondem 503; o resto do site funciona.

### Ritmo das surpresas

O `unstable_user` e o `chaos_user` recebem, no login, uma agenda de incidentes de surpresa para as 2 horas da sessão. Mesma seed, mesma agenda (contada a partir da hora do login).

| Usuário         | Primeira surpresa                 | Intervalo entre o fim de uma e o começo da próxima | Duração         |
| --------------- | --------------------------------- | -------------------------------------------------- | --------------- |
| `unstable_user` | entre 60 e 120 s depois do login  | entre 120 e 240 s                                  | entre 10 e 30 s |
| `chaos_user`    | entre 180 e 300 s depois do login | entre 300 e 480 s                                  | entre 10 e 30 s |

- O tipo é sorteado entre os cinco. Manutenção avisa 15 s antes; lentidão tem atraso de 2000 a 5000 ms.
- Um teste de até 1 minuto, logo depois do login, nunca pega surpresa. Uma suíte de 10 minutos costuma pegar duas a quatro.
- Uma surpresa que chega durante um incidente sob comando é pulada.
- `GET /api/test/incident` mostra as próximas em `proximos`. Para a suíte ficar estável, cancele-as com `DELETE /api/test/incident/surpresas`.
- Para repetir uma agenda, informe a mesma seed no login.

### Fazer os avisos chegarem com o relógio

Os avisos por data seguem o relógio da sessão, e o site os calcula em segundos (com o canal aberto, a cada 5 s):

- **Aluguel vencendo:** o aluguel inicial ativo (7 dias) vence em 2 dias. Avance 1 dia e algumas horas (`{ "dias": 1, "horas": 3 }`) para ficar a 24 horas ou menos do vencimento: chega "Seu aluguel vence amanhã".
- **Aluguel vencido:** avance mais 2 dias: chega "Seu aluguel terminou". Se avançar tudo de uma vez (por exemplo, 30 dias), chega só o "terminou".
- **Teste grátis:** comece o teste (7 dias) e avance 6 dias e algumas horas: chega "Seu teste grátis termina amanhã".
- **Promoção:** coloque na lista de desejos um jogo em promoção e avance até 24 horas antes do fim dela.
- Os avisos já dados não se repetem. O reset (`POST /api/test/reset`) apaga as notificações, e os avisos podem sair de novo.

## Caixa de areia e reset

- Cada login tem os seus próprios dados de teste (carrinho, biblioteca, aluguéis...), que começam num estado inicial conhecido.
- `POST /api/test/reset` (ou **"Resetar dados de teste"** em "Minha sessão") volta os dados da sessão ao estado inicial.

## Biblioteca inicial

- Todo usuário de teste começa com **2 jogos comprados**, a **biblioteca inicial**: **Torres de Cristal** (`torres-de-cristal`) e **Arena de Gelo** (`arena-de-gelo`), com 2 pedidos pagos no histórico: **GB-0001** (Torres de Cristal) e **GB-0002** (Arena de Gelo), cartão final 1111, 1x, e-mail `<username>@exemplo.test`. O próximo pedido é o **GB-0004** (o GB-0003 é dos aluguéis iniciais, abaixo). Nenhum dos dois jogos está em promoção.
- Contas do cadastro começam com a biblioteca vazia e sem pedidos: o primeiro pedido é o **GB-0001**.
- Um pedido recusado também consome um número de pedido.
- O reset volta a este estado e esvazia o carrinho.

## Aluguéis iniciais

- Todo usuário de teste também começa com **2 aluguéis**, vindos do pedido pago **GB-0003** (feito 5 dias antes do dia de hoje da sessão, cartão final 1111, 1x):
  - **Reino de Quartzo** (`reino-de-quartzo`), 3 dias, **aluguel expirado** (venceu há 2 dias): serve para testar "Jogar" sem acesso, "Alugar de novo" e `dias_restantes` 0;
  - **Noite sem Lua** (`noite-sem-lua`), 7 dias, **ativo**, vence em 2 dias: serve para "Jogar", "Renovar" e para ver o vencimento chegar.
  - Os aluguéis iniciais acima são o comportamento documentado (o do `qa_user`). Se um usuário com bugs estiver sem aluguel ativo, alugue um jogo para ter um.
- Contas do cadastro começam sem aluguéis. O reset volta aos dois aluguéis, com as datas recalculadas pelo relógio da sessão.
- `GET /api/library` responde `{ comprados, alugados }`.

## Aluguel e o relógio

Toda data de aluguel segue o **horário de Brasília** (UTC−3 fixo, sem horário de verão) e o relógio do produto da sessão. O aluguel de N dias com início no dia D vale de D a D + N − 1 e vence às 00:00 de D + N. Use o relógio para chegar nos momentos que importam, sem esperar:

- **Virar o dia:** avance até pouco depois das 00:00 (horário de Brasília) para ver um aluguel agendado começar ou um ativo vencer. Veja a hora atual em `GET /api/test/clock`.
- **Aluguel expirado:** avance `{ "dias": 3 }` (ou até depois das 00:00 do dia do vencimento) e leia o aluguel: o status vira `expirado`, `dias_restantes` vale 0 e "Jogar" responde 403 "Seu aluguel expirou.".
- **Agendado para ativo:** alugue com início futuro, leia o status `agendado` e avance até o dia de início.
- **Início que passou:** com um aluguel de início hoje no carrinho, avance 1 dia e tente pagar: 409 "A data de início de um aluguel já passou. Escolha outra.".
- **Fim de mês e de ano:** o calendário do painel vai até hoje + 30 dias, então avance o relógio até perto da virada e alugue com início nos últimos dias do mês para conferir o vencimento no mês seguinte.
- O relógio só anda para frente. `POST /api/test/clock/reset` volta ao horário real, e `POST /api/test/reset` volta os dados.
- Todo usuário de teste já entra com um aluguel ativo e um expirado (veja "Aluguéis iniciais").

## Assinatura e o relógio

- **Todos** os usuários de teste e as contas do cadastro começam **sem assinatura** e com o teste grátis disponível. O reset volta a este estado (e devolve o teste grátis).
- Toda data da assinatura é um dia de **horário de Brasília**, pelo relógio da sessão. Veja o dia atual em `hoje` (`GET /api/plans`, com login) e a hora em `GET /api/test/clock`.
- **Fim do teste grátis:** comece o teste (7 dias) e avance o relógio até 00:00 do dia hoje + 7 (por exemplo, `{ "dias": 7 }` logo depois de assinar, passando da meia-noite): a próxima leitura cobra o plano e a assinatura vira `ativa`. Um dia antes ela ainda é `teste`.
- **Renovação:** assine sem teste e avance um mês: a cobrança `AS-0002` aparece em `GET /api/subscription/charges`. Avançar vários meses de uma vez processa uma cobrança por mês.
- **Dia 31:** avance o relógio até 31/01 e assine sem teste. Avance até 01/03: a cobrança cai em 28/02, o último dia do mês curto. Avance até 01/04: a próxima cobrança volta ao dia 31, em 31/03.
- **Pendência:** assine com o cartão `4000 0000 0000 0341` (aprova ao assinar) e avance um mês: a renovação é recusada e a assinatura fica `pendente`, sem acesso aos jogos do plano. "Pagar agora" recusa de novo; a saída é trocar o cartão (`PUT /api/subscription/card`). Avançando 7 dias a partir da recusa, a assinatura é `encerrada`.
- **Cartão que vence:** assine com uma validade próxima (como `12/26`) e avance o relógio para depois dela: a renovação recusa com "Cartão vencido.".
- **Upgrade proporcional:** faça o upgrade no meio do período e compare o valor cobrado com `(4990 − 2990) × dias_restantes ÷ dias_no_periodo`.
- O relógio só anda para frente; `POST /api/test/clock/reset` volta ao horário real.

## Cartões mágicos

No checkout e na assinatura, o número do cartão decide o resultado (todos passam na verificação de Luhn):

| Número                       | Resultado                                                                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `4111 1111 1111 1111`        | Aprovado                                                                                                                                                      |
| `4000 0000 0000 0002`        | Recusado: "Pagamento recusado pelo emissor."                                                                                                                  |
| `4000 0000 0000 9995`        | Recusado: "Saldo insuficiente."                                                                                                                               |
| `4000 0000 0000 0341`        | Aprova ao assinar, trocar o cartão e no upgrade, mas **recusa toda cobrança no cartão salvo** (renovação e "Pagar agora"): "Pagamento recusado pelo emissor." |
| Qualquer outro número válido | Aprovado                                                                                                                                                      |

## Cupons de teste

`BEMVINDO10` (10%), `MENOS20` (R$ 20,00 a partir de R$ 100,00), `VERAO2025` (expirado) e `UMAVEZ` (15%, um pedido pago por sessão). As regras completas estão em "Carrinho e compra".

## Relógio do produto (por sessão)

Toda regra de data do produto (aluguel, assinatura, promoções, validade do cartão e prazo do Pix) segue o relógio de teste da sessão.

| Rota                           | O que faz                                                                              |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| `GET /api/test/clock`          | Hora atual da sessão (`agora`, `deslocamento_segundos`, `deslocamento_login_segundos`) |
| `POST /api/test/clock/advance` | Avança: `{ "dias": 8 }`, `{ "horas": 2, "minutos": 30 }`...                            |
| `POST /api/test/clock/reset`   | Volta o relógio do produto à hora real                                                 |

- O relógio só anda para frente, até 3650 dias no total. Valores inválidos → **422**.
- **Promoções e Pix:** avançar o relógio encerra promoções (o total do checkout pode mudar) e vence o Pix aguardando: 30 minutos depois de criado, o pedido vira `expirado`.
- **Avançar o relógio do produto não desloga.** Você pode avançar 8 dias e continuar logado para conferir o resultado.

## Relógio do login (prazos da sessão)

Os prazos da sessão (token de acesso de 15 minutos, inatividade de 30 minutos, duração máxima de 2 horas) seguem o **relógio do login**. Para testá-los sem esperar, avance o relógio com `"afeta_login": true`:

- `{ "minutos": 16, "afeta_login": true }`: o token de acesso atual vence.
- `{ "minutos": 31, "afeta_login": true }`: a próxima requisição encontra a sessão inativa.
- `{ "horas": 2, "afeta_login": true }`: a sessão passa da duração máxima.

O `afeta_login` avança os dois relógios juntos. O relógio do login nunca volta: o reset do relógio volta só o do produto.

## Relógio da conta (prazos dos e-mails)

Cadastro, confirmação e recuperação de senha acontecem sem login. Os prazos dos códigos enviados por e-mail seguem o **relógio da conta**:

| Rota                                   | O que faz                                   |
| -------------------------------------- | ------------------------------------------- |
| `GET /api/test/account-clock?email=`   | Hora atual da conta                         |
| `POST /api/test/account-clock/advance` | Avança: `{ "email": "...", "minutos": 16 }` |
| `POST /api/test/account-clock/reset`   | Volta à hora real: `{ "email": "..." }`     |

- Não exigem login. E-mail sem conta → **404**. Mesmas regras de avanço do relógio da sessão.

## No site publicado

Se você treina num site GameBug publicado na internet (e não no seu computador), vale saber:

- **Sessões e dados de teste somem.** Uma sessão sem uso há 7 dias (tempo real, não o relógio de teste) é apagada com tudo o que ela criou: carrinho, pedidos, biblioteca, notificações. As contas cadastradas ficam, mas cada login continua começando numa caixa de areia nova. Não guarde nada importante no site.
- **O site é compartilhado.** Outras pessoas também usam, e os dados de cadastro não são privados. Use e-mails fictícios, como `qa+<algo-único>@exemplo.test`, e nunca dados reais.
- **Existe um limite de requisições por endereço IP.** Passando dele, a API responde **429** (`application/problem+json`, `title` "Muitas requisições") com o cabeçalho **`Retry-After`**, que traz em segundos inteiros quanto falta para tentar de novo. A janela é de 60 segundos e o limite vale para a API (a página e os arquivos do site não contam). As rotas de login, cadastro, confirmação de e-mail, reenvio de código e recuperação de senha têm um limite próprio, menor. Quem tem o mesmo IP (a mesma rede, por exemplo) divide o limite.
- **Numa suíte grande**, uma bateria de testes de API rápida pode bater nesse limite. Espere o tempo do `Retry-After` antes de continuar, ou rode o GameBug localmente, onde **não há limite**.
- **Incidentes e o limite:** o efeito de um incidente de teste vem antes do limite. Uma resposta 503 de incidente não conta no limite, e, na lentidão, o 429 chega depois do atraso. A regra completa está em [Notificações e incidentes](09-notificacoes-e-incidentes).
- **Rodando localmente** não há limite de requisições. A remoção das sessões paradas há 7 dias acontece também no seu computador.
