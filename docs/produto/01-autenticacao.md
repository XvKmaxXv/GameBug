# Autenticação

Esta página define como se entra e se sai do GameBug e como a sessão se comporta. Ela vale para a tela e para a API.

## Quem pode entrar

| Tipo              | Como entra                                                              | Senha                                                          |
| ----------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------- |
| Usuário de teste  | Pelo **nome de usuário** (ex.: `qa_user`), exatamente como está escrito | A senha comum dos usuários de teste, mostrada na tela de login |
| Conta do cadastro | Pelo **e-mail** usado no cadastro                                       | A senha escolhida no cadastro                                  |

- O campo da tela se chama **"Usuário ou e-mail"**. Se o valor tiver `@`, ele é tratado como e-mail. Senão, como nome de usuário.
- O e-mail é comparado sem diferenciar maiúsculas de minúsculas e sem espaços nas pontas.
- O nome de usuário é comparado **exatamente**: `QA_USER`, ou `qa_user` com espaços antes ou depois, não entram.
- A lista de usuários de teste e a senha comum estão no [Guia de teste](/docs/90-guia-de-teste).

### Seed (só para o `chaos_user` e o `unstable_user`)

- A tela tem a seção **"Opções de teste"**, com o campo opcional **"Seed (só chaos_user e unstable_user)"**. Na API, é o campo `seed` do login.
- No `chaos_user`, a seed sorteia os bugs da sessão e a agenda de incidentes de surpresa; no `unstable_user`, só a agenda de incidentes de surpresa. Sem seed, o site gera uma, que aparece em `GET /api/auth/me`.
- A seed tem de 1 a 32 caracteres: letras, números, `_` e `-`. Seed inválida → **422**, para qualquer usuário.
- Para os outros usuários, uma seed válida é ignorada: a sessão não tem seed (`seed: null` em `GET /api/auth/me`).

## Login

`POST /api/auth/login` com `{ "usuario": "...", "senha": "...", "seed": "..." }`.

| Situação                                                | Resposta                                                          |
| ------------------------------------------------------- | ----------------------------------------------------------------- |
| Usuário e senha corretos                                | **200**, com `access_token`, `token_type: "Bearer"` e `expira_em` |
| Usuário inexistente ou senha errada                     | **401** "Usuário ou senha inválidos."                             |
| Conta do cadastro ainda não confirmada                  | **403** "Confirme seu e-mail antes de entrar."                    |
| Corpo sem `usuario` ou `senha`, ou com campos inválidos | **422**, com a lista de erros por campo                           |

- A mensagem do 401 é **sempre a mesma**, para não revelar se o usuário existe.
- Cada login cria uma **sessão nova**, com dados de teste próprios ("caixa de areia") e relógio de teste próprio.
- O login entrega dois cookies (veja "Tokens"). Pela API, use o `access_token` no cabeçalho `Authorization: Bearer <token>`. No Swagger, use o botão **"Authorize"**.

## Tokens

| Token                  | Onde viaja                                                                                 | Validade            |
| ---------------------- | ------------------------------------------------------------------------------------------ | ------------------- |
| **Token de acesso**    | Cookie `gb_access` (tela) ou `Authorization: Bearer` (API). Também volta no corpo do login | **15 minutos**      |
| **Token de renovação** | Só no cookie `gb_refresh`                                                                  | Até a sessão acabar |

- Os dois cookies são `HttpOnly` (o JavaScript da página não os lê) e `SameSite=Strict`. O `gb_refresh` só é enviado para `/api/auth`.
- O token de acesso é um **JWT** com `sub` (o usuário), `sid` (a sessão), `iat` e `exp`.
- Se a requisição trouxer o cabeçalho `Authorization: Bearer` e o cookie ao mesmo tempo, **vale o cabeçalho**.
- Um token de acesso adulterado, expirado ou de uma sessão encerrada → **401** "Sessão expirada ou inválida.".

## Renovação

`POST /api/auth/refresh`, com o cookie `gb_refresh`.

- Devolve **200** com um novo token de acesso (no corpo e no cookie) e um **novo** token de renovação no cookie. O token de renovação usado deixa de valer (**rotação**).
- Um token de renovação recém-trocado ainda vale por **10 segundos** (tolerância para duas abas renovando ao mesmo tempo): nesse intervalo, reaproveitá-lo devolve um par novo e a sessão continua.
- Se um token de renovação **já trocado** for reaproveitado **mais de 10 segundos** depois da troca, a sessão inteira é encerrada por segurança e a resposta é **401**.
- Sem cookie, cookie inválido ou sessão encerrada → **401**.
- A renovação **não** conta como atividade do usuário (veja "Inatividade").

### No site

- Quando o token de acesso vence durante o uso, o site renova sozinho, sem o usuário perceber, e repete a ação. Uma compra no meio do caminho continua normalmente.
- Se a renovação não for possível, o site leva à tela de login com o aviso **"Sua sessão expirou. Entre novamente."**, anunciado para leitores de tela.
- Quem abre uma página de entrada (login, cadastro, confirmação, "Esqueci minha senha" ou redefinição) depois que a sessão morreu sem página aberta (navegador fechado, por exemplo) não vê esse aviso: está indo entrar de novo.

## Inatividade e duração máxima

| Regra              | Valor          | O que acontece                                                          |
| ------------------ | -------------- | ----------------------------------------------------------------------- |
| **Inatividade**    | **30 minutos** | Sem nenhuma requisição autenticada por 30 minutos, a sessão é encerrada |
| **Duração máxima** | **2 horas**    | 2 horas depois do login, a sessão é encerrada, mesmo com uso contínuo   |

- Depois de encerrada, toda requisição da sessão responde **401** "Sessão expirada ou inválida.". É preciso entrar de novo, o que cria uma sessão nova.
- Esses prazos seguem o **relógio do login** da sessão, que pode ser avançado para testar sem esperar (veja o [Guia de teste](/docs/90-guia-de-teste)).

## Logout

`POST /api/auth/logout` (ou o item **"Sair"** do menu do usuário).

- Encerra a sessão **no servidor**: o token de acesso e o token de renovação dela deixam de valer na hora, mesmo que alguém tenha guardado uma cópia.
- Apaga os cookies e responde **204**.
- Sair sem estar logado também responde **204**.

## Dados da sessão atual

`GET /api/auth/me` devolve:

```json
{
  "usuario": {
    "login": "qa_user",
    "nome": "qa_user",
    "tipo": "pre_cadastrado",
    "nome_exibicao": "qa_user",
    "tem_avatar": false
  },
  "sessao": {
    "id": "…",
    "inicio": "2026-01-10T12:00:00.000Z",
    "expira_em": "2026-01-10T14:00:00.000Z",
    "agora": "2026-01-10T12:05:00.000Z",
    "seed": null
  }
}
```

- `tipo` é `pre_cadastrado` (usuário de teste) ou `conta` (conta do cadastro). Para contas, `login` é o e-mail e `nome` é o nome cadastrado.
- `nome_exibicao` é o nome mostrado no menu do usuário (começa igual ao nome) e `tem_avatar` diz se há foto de perfil (veja [Área do usuário](08-area-do-usuario)).
- `expira_em` é o fim da duração máxima. `agora` é a hora do relógio de teste do produto.
- `seed` só aparece preenchida para o `chaos_user` e o `unstable_user`.
- Sem sessão válida → **401**.

## Telas

- **Login** (`/login`): "Usuário ou e-mail", "Senha", "Opções de teste" (seed), botão **"Entrar"**, links **"Esqueci minha senha"** e **"Criar conta"**, e um bloco com os usuários de teste e a senha comum. Erros de login aparecem anunciados para leitores de tela. Depois de entrar, o site volta para a página que o usuário tentava abrir, ou para a home.
- **Cabeçalho:** a barra tem **Início**, **Jogos**, **Biblioteca** (só com login), **Assinatura** e **Documentação**, além dos ícones de notificações e carrinho. Logado, o botão de avatar **"Menu da conta"** abre um menu com o nome e o usuário, **Perfil**, **Pedidos**, **Lista de desejos**, **Minha sessão** e **Sair**. Sem login, o cabeçalho mostra **"Entrar"**. No celular, um menu lateral lista tudo isso diretamente.
- **Minha sessão** (`/minha-sessao`): dados de `/api/auth/me` e o botão **"Resetar dados de teste"**.
- Páginas que exigem login levam à tela de login e voltam para a página depois de entrar.

## Critérios de aceite

- **Dado** o `qa_user` com a senha comum, **quando** ele entra, **então** recebe 200, um `access_token` e os cookies `gb_access` e `gb_refresh`.
- **Dado** um usuário com a senha errada, **quando** ele tenta entrar, **então** recebe 401 "Usuário ou senha inválidos.".
- **Dado** um token de acesso emitido há mais de 15 minutos, **quando** ele é usado, **então** a API responde 401, e a renovação devolve um token novo que funciona.
- **Dado** um token de renovação já trocado, **quando** ele é usado de novo em até 10 segundos, **então** a renovação funciona; **quando** é usado mais de 10 segundos depois, **então** a sessão é encerrada.
- **Dado** uma sessão sem uso por 30 minutos, **quando** ela é usada, **então** a API responde 401.
- **Dado** uma sessão com 2 horas, **quando** ela é usada, **então** a API responde 401, mesmo que tenha sido usada o tempo todo.
- **Dado** um logout, **quando** o token de acesso ou o de renovação antigos são usados, **então** a API responde 401.
- **Dado** o site aberto com o token de acesso vencido, **quando** o usuário age, **então** a ação acontece normalmente, sem pedir login.
- **Dado** a sessão encerrada, **quando** o site percebe, **então** mostra "Sua sessão expirou. Entre novamente." anunciado para leitores de tela.
