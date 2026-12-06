# Guia de teste

Este guia explica as **ferramentas de teste** do GameBug: os usuários disponíveis, a seed, os relógios de teste e o reset. Elas não fazem parte do produto; existem para você montar cenários e testar sem esperar.

## Usuários de teste

Todos usam a mesma senha: **`gamebug123`**.

| Usuário                 | Para que serve                                                                                |
| ----------------------- | --------------------------------------------------------------------------------------------- |
| `qa_user`               | **Referência, sem bugs.** Sempre se comporta conforme a documentação                          |
| `auth_bug_user`         | Bugs de login e sessão                                                                        |
| `checkout_bug_user`     | Bugs de carrinho, cupom, checkout e pedidos (a partir da Etapa 3)                             |
| `rental_bug_user`       | Bugs de aluguel: datas, vencimento, calendário, renovação e "Jogar" (Etapa 4)                 |
| `subscription_bug_user` | Bugs de assinatura: planos, cobrança, upgrade, downgrade, cancelamento (Etapa 5)              |
| `profile_bug_user`      | Bugs da área do usuário: perfil, avatar, histórico, lista de desejos e tela do jogo (Etapa 6) |
| `visual_bug_user`       | Bugs visuais (no catálogo, a partir da Etapa 2)                                               |
| `slow_user`             | Lentidão e carregamentos demorados (no catálogo, a partir da Etapa 2)                         |
| `flaky_user`            | Falhas intermitentes (no catálogo, a partir da Etapa 2)                                       |
| `unstable_user`         | Incidentes de surpresa (a partir da Etapa 7)                                                  |
| `chaos_user`            | Bugs sorteados a cada login, a partir de uma seed                                             |

- Usuários de teste entram pelo nome de usuário e não têm e-mail.
- Vários testes podem usar o mesmo usuário ao mesmo tempo: cada login tem a sua própria sessão.
- **Sem login não há bugs:** um visitante navegando no catálogo sem entrar sempre vê o comportamento correto. Os bugs só aparecem para quem entrou com um usuário que os tem.

## Contas do cadastro

- Contas criadas em **"Criar conta"** não têm bugs, como o `qa_user`.
- **Exceção:** contas com e-mail terminado em **`@auth-bug.test`** (ex.: `ana@auth-bug.test`) têm os bugs de login, sessão, cadastro e recuperação de senha. Use-as para treinar esses fluxos com bugs.
- Use um **e-mail único** por teste, como `qa+<algo-único>@exemplo.test`: a caixa de e-mail é por destinatário, e os e-mails do pedido vão para o e-mail digitado no checkout.

## Seed do `chaos_user`

- A cada login, o `chaos_user` recebe um conjunto de bugs sorteado a partir de uma **seed**.
- Informe a seed no login (campo **"Seed (só chaos_user)"** em "Opções de teste", ou `seed` na API) para repetir exatamente o mesmo conjunto. Sem seed, o site gera uma, que aparece em `GET /api/auth/me`.

> A seed vale para uma **versão do catálogo de bugs**. Quando uma etapa nova acrescenta bugs (como os de carrinho e compra da Etapa 3, os de aluguel da Etapa 4, os de assinatura da Etapa 5 e os da área do usuário da Etapa 6), a mesma seed passa a sortear outro conjunto. Com a Etapa 6, o sorteio do `chaos_user` passa a ter **62 bugs** (eram 50), e as seeds já anotadas sorteiam outro conjunto. Para repetir um cenário antigo, anote também a versão (etapa) em que ele foi gravado.

## Área do usuário

Regras em [Área do usuário](08-area-do-usuario). Atalhos para testar:

- **Passar de 10 linhas no histórico:** o usuário de teste começa com 3 linhas (`GB-0001` a `GB-0003`). Adicione **8 adições** à lista de desejos (8 jogos diferentes, que você não comprou) e o histórico fica com 11 linhas: a página 2 tem 1 linha.
- **Arquivos para o avatar** (prepare antes, fora do site):
  - uma imagem pequena válida (PNG, JPEG ou WebP de poucos KB);
  - uma imagem **acima de 1 MB** (e abaixo de 10 MB), para o erro "A imagem deve ter no máximo 1 MB.";
  - um arquivo **acima de 10 MB**, para o 413 "O arquivo passa do limite de envio (10 MB).";
  - um **texto renomeado para `.png`**, para o erro "Envie uma imagem PNG, JPEG ou WebP." (a API olha o conteúdo, não a extensão).
- O reset apaga perfil editado, foto e lista de desejos.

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
- **Mudança de resposta:** `GET /api/library` passou de uma lista a `{ comprados, alugados }`. Quem usava a forma antiga precisa atualizar.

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
