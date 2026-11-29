# Guia de teste

Este guia explica as **ferramentas de teste** do GameBug: os usuários disponíveis, a seed, os relógios de teste e o reset. Elas não fazem parte do produto; existem para você montar cenários e testar sem esperar.

## Usuários de teste

Todos usam a mesma senha: **`gamebug123`**.

| Usuário                 | Para que serve                                                        |
| ----------------------- | --------------------------------------------------------------------- |
| `qa_user`               | **Referência, sem bugs.** Sempre se comporta conforme a documentação  |
| `auth_bug_user`         | Bugs de login e sessão                                                |
| `checkout_bug_user`     | Bugs de carrinho, cupom e pagamento (a partir da Etapa 3)             |
| `rental_bug_user`       | Bugs de aluguel (a partir da Etapa 4)                                 |
| `subscription_bug_user` | Bugs de assinatura (a partir da Etapa 5)                              |
| `visual_bug_user`       | Bugs visuais (no catálogo, a partir da Etapa 2)                       |
| `slow_user`             | Lentidão e carregamentos demorados (no catálogo, a partir da Etapa 2) |
| `flaky_user`            | Falhas intermitentes (no catálogo, a partir da Etapa 2)               |
| `unstable_user`         | Incidentes de surpresa (a partir da Etapa 7)                          |
| `chaos_user`            | Bugs sorteados a cada login, a partir de uma seed                     |

- Usuários de teste entram pelo nome de usuário e não têm e-mail.
- Vários testes podem usar o mesmo usuário ao mesmo tempo: cada login tem a sua própria sessão.
- **Sem login não há bugs:** um visitante navegando no catálogo sem entrar sempre vê o comportamento correto. Os bugs só aparecem para quem entrou com um usuário que os tem.

## Contas do cadastro

- Contas criadas em **"Criar conta"** não têm bugs, como o `qa_user`.
- **Exceção:** contas com e-mail terminado em **`@auth-bug.test`** (ex.: `ana@auth-bug.test`) têm os bugs de login, sessão, cadastro e recuperação de senha. Use-as para treinar esses fluxos com bugs.
- Use e-mails únicos por teste, como `qa+<algo-único>@exemplo.test`.

## Seed do `chaos_user`

- A cada login, o `chaos_user` recebe um conjunto de bugs sorteado a partir de uma **seed**.
- Informe a seed no login (campo **"Seed (só chaos_user)"** em "Opções de teste", ou `seed` na API) para repetir exatamente o mesmo conjunto. Sem seed, o site gera uma, que aparece em `GET /api/auth/me`.

> A seed vale para uma **versão do catálogo de bugs**. Quando uma etapa nova acrescenta bugs, a mesma seed passa a sortear outro conjunto. Para repetir um cenário antigo, anote também a versão (etapa) em que ele foi gravado.

## Caixa de areia e reset

- Cada login tem os seus próprios dados de teste (carrinho, biblioteca, aluguéis...), que começam num estado inicial conhecido.
- `POST /api/test/reset` (ou **"Resetar dados de teste"** em "Minha sessão") volta os dados da sessão ao estado inicial.

## Relógio do produto (por sessão)

Toda regra de data do produto (aluguel, assinatura, promoções) segue o relógio de teste da sessão.

| Rota                           | O que faz                                                                              |
| ------------------------------ | -------------------------------------------------------------------------------------- |
| `GET /api/test/clock`          | Hora atual da sessão (`agora`, `deslocamento_segundos`, `deslocamento_login_segundos`) |
| `POST /api/test/clock/advance` | Avança: `{ "dias": 8 }`, `{ "horas": 2, "minutos": 30 }`...                            |
| `POST /api/test/clock/reset`   | Volta o relógio do produto à hora real                                                 |

- O relógio só anda para frente, até 3650 dias no total. Valores inválidos → **422**.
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
