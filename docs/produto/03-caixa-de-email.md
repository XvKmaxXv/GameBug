# Caixa de e-mail

O GameBug **nunca envia e-mail de verdade**. Todo e-mail que o site enviaria cai nesta caixa de entrada simulada, aberta a qualquer pessoa, já que todos os dados são fictícios.

## Como usar

- **Tela:** `/inbox`. Informe o e-mail do destinatário para ver a lista: remetente, assunto, data e se já foi lido. Clique numa mensagem para abrir; abrir marca como lida. Os links da mensagem são clicáveis.
- **API:**

| Rota                           | O que faz                                                           |
| ------------------------------ | ------------------------------------------------------------------- |
| `GET /api/inbox?to={email}`    | Lista as mensagens do destinatário, da mais nova para a mais antiga |
| `GET /api/inbox/{id}`          | Lê uma mensagem                                                     |
| `POST /api/inbox/{id}/read`    | Marca como lida (**204**)                                           |
| `DELETE /api/inbox?to={email}` | Apaga todas as mensagens do destinatário (**204**)                  |

- `to` ausente ou com formato inválido → **422**. Destinatário sem mensagens → **200** com lista vazia. Mensagem inexistente → **404**.
- O destinatário é comparado sem diferenciar maiúsculas de minúsculas, como num provedor de e-mail real.
- Cada mensagem tem `id`, `para`, `assunto`, `corpo_texto`, `corpo_html`, `links` (lista), `codigo` (o código de 6 dígitos, quando houver), `enviado_em` e `lido`.
- As mensagens são apagadas depois de 7 dias.

## Dica para testes automatizados

A caixa é **por destinatário**. Para suítes paralelas não pegarem e-mails umas das outras, use um endereço único em cada teste, por exemplo `qa+<algo-único>@exemplo.test`.

## E-mails desta área

| Assunto                              | Quando chega                              | Conteúdo                                                                                                                                                                                                       |
| ------------------------------------ | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Confirme seu cadastro no GameBug** | Depois do cadastro                        | Código de 6 dígitos e link para `/confirmar?token=…`. "Válido por 24 horas."                                                                                                                                   |
| **Seu novo código de confirmação**   | Ao pedir "Reenviar código"                | Novo código e novo link. O anterior deixa de valer. "Válido por 24 horas."                                                                                                                                     |
| **Redefinição de senha**             | Ao pedir a recuperação de uma conta ativa | Código de 6 dígitos e link para `/redefinir-senha?token=…`. "Válido por 15 minutos."                                                                                                                           |
| **Sua senha foi alterada**           | Depois de redefinir a senha               | Aviso de que a senha foi trocada e de que as sessões abertas foram encerradas                                                                                                                                  |
| **Pedido GB-XXXX confirmado**        | Pedido pago (cartão ou Pix)               | Itens (aluguel novo como "Aluguel — N dias, de DD/MM/AAAA a DD/MM/AAAA", do início ao último dia coberto; renovação como "Renovação — N dias, até DD/MM/AAAA"), total, forma de pagamento e link para o pedido |
| **Pague seu Pix: pedido GB-XXXX**    | Pedido Pix criado                         | Código copia e cola, total, prazo de 30 minutos e link para o pedido                                                                                                                                           |

- O remetente é sempre `GameBug <nao-responda@gamebug.test>`.
- A data de cada e-mail segue o relógio da conta destinatária. Nos e-mails do pedido, o destinatário é o e-mail digitado no checkout e a data segue o relógio da sessão.
