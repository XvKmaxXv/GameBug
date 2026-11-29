# Cadastro e recuperação de senha

Esta página define como criar uma conta, confirmar o e-mail e recuperar a senha. Os e-mails citados aqui chegam na [Caixa de e-mail](/docs/03-caixa-de-email) simulada: o GameBug nunca envia e-mail de verdade.

## Regras dos campos

| Campo                             | Regra                                                              |
| --------------------------------- | ------------------------------------------------------------------ |
| Nome                              | De 2 a 60 caracteres                                               |
| E-mail                            | Formato de e-mail válido, até 254 caracteres                       |
| Senha                             | De 8 a 64 caracteres, com pelo menos **uma letra** e **um número** |
| Confirmação de senha (só na tela) | Igual à senha                                                      |

- O e-mail é guardado e comparado **em minúsculas e sem espaços nas pontas**. `Ana@Exemplo.test` e `ana@exemplo.test` são o mesmo e-mail.
- Campos inválidos → **422**, com a lista de erros por campo (`errors: [{ campo, mensagem }]`). Na tela, cada erro aparece junto do seu campo.

## Cadastro

`POST /api/auth/register` com `{ "nome": "...", "email": "...", "senha": "..." }`, ou a tela **"Criar conta"** (`/cadastro`).

| Situação             | Resposta                                           |
| -------------------- | -------------------------------------------------- |
| Dados válidos        | **201** `{ "email": "...", "status": "pendente" }` |
| E-mail já cadastrado | **409** "Este e-mail já está cadastrado."          |
| Dados inválidos      | **422**                                            |

- A conta nasce **pendente** e não consegue entrar até confirmar o e-mail.
- O e-mail **"Confirme seu cadastro no GameBug"** chega na caixa com um **código de 6 dígitos** e um **link** de confirmação. Os dois valem por **24 horas**.
- Na tela, depois de cadastrar, o site leva para a confirmação.
- Contas do cadastro **não têm bugs** e se comportam como o `qa_user`.
- Contas pendentes há mais de 7 dias são apagadas automaticamente.

## Confirmação

`POST /api/auth/confirm` com `{ "email": "...", "codigo": "123456" }` ou `{ "token": "..." }` (o token vem no link), ou a tela `/confirmar`.

| Situação                                         | Resposta                                        |
| ------------------------------------------------ | ----------------------------------------------- |
| Código ou link corretos e dentro do prazo        | **200** `{ "email": "...", "status": "ativa" }` |
| Código errado, expirado, já usado ou substituído | **422** "Código inválido ou expirado."          |

- Abrir o link do e-mail confirma a conta sozinho.
- Confirmar **não** faz login: a tela leva ao login com **"Conta confirmada. Entre com seu e-mail e senha."**.
- **Reenviar código:** `POST /api/auth/confirm/resend` com `{ "email": "..." }`, ou o botão **"Reenviar código"**. Responde **202**, envia **"Seu novo código de confirmação"** e o código anterior deixa de valer.

## Recuperação de senha

### Pedir

`POST /api/auth/password/forgot` com `{ "email": "..." }`, ou a tela **"Esqueci minha senha"** (`/esqueci-senha`).

- A resposta é **sempre 202** "Se o e-mail estiver cadastrado, enviaremos as instruções.", exista a conta ou não. Assim ninguém descobre quais e-mails têm conta.
- Se a conta existir e estiver **ativa**, chega o e-mail **"Redefinição de senha"**, com um código de 6 dígitos e um link. Os dois valem por **15 minutos**.
- Pedir de novo invalida o código anterior.
- Usuários de teste (como o `qa_user`) não têm e-mail e não usam a recuperação de senha. A senha deles não pode ser trocada.

### Definir a nova senha

`POST /api/auth/password/reset` com `{ "email": "...", "codigo": "123456", "nova_senha": "..." }` ou `{ "token": "...", "nova_senha": "..." }`, ou a tela `/redefinir-senha`.

| Situação                              | Resposta                               |
| ------------------------------------- | -------------------------------------- |
| Código ou link válidos e senha válida | **200** `{ "email": "..." }`           |
| Código inválido, expirado ou já usado | **422** "Código inválido ou expirado." |
| Nova senha fora da regra              | **422**                                |

- A senha antiga deixa de valer, e **todas as sessões abertas** daquela conta são encerradas.
- Chega o e-mail **"Sua senha foi alterada"**.

## Prazos e o relógio da conta

- Os prazos dos códigos (24 horas para confirmação, 15 minutos para recuperação) seguem o **relógio da conta**. Ele pode ser avançado para testar a expiração sem esperar: veja o [Guia de teste](/docs/90-guia-de-teste).

## Critérios de aceite

- **Dado** um cadastro válido, **quando** ele é enviado, **então** a conta fica pendente e o e-mail de confirmação chega com código e link.
- **Dado** uma conta pendente, **quando** ela tenta entrar, **então** recebe 403 "Confirme seu e-mail antes de entrar.".
- **Dado** o código correto, **quando** a conta é confirmada, **então** o login com e-mail e senha funciona.
- **Dado** um código de confirmação com mais de 24 horas, **quando** ele é usado, **então** a resposta é 422.
- **Dado** um e-mail já cadastrado, com ou sem maiúsculas, **quando** alguém tenta cadastrá-lo de novo, **então** a resposta é 409.
- **Dado** um pedido de recuperação, **quando** o código é usado em até 15 minutos com uma senha válida, **então** a senha muda e as sessões antigas são encerradas.
- **Dado** um código de recuperação com mais de 15 minutos, **quando** ele é usado, **então** a resposta é 422.
- **Dado** um e-mail sem conta, **quando** a recuperação é pedida, **então** a resposta é 202 com a mesma mensagem e nenhum e-mail é enviado.
