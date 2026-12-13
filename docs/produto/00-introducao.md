# Documentação oficial do GameBug

Esta é a **documentação oficial do produto** GameBug: as regras de negócio e os critérios de aceite de cada funcionalidade, escritos como se viessem de um PO.

## O que esta documentação descreve

- Ela descreve **só o comportamento correto** do site e da API.
- Ela é a **fonte de verdade**, junto com o usuário de referência `qa_user`: o que o `qa_user` vê é sempre o que está escrito aqui.
- Os casos de teste se derivam dela. Se o site se comportar diferente do que está escrito aqui, você encontrou um defeito.
- O contrato técnico da API (rotas, campos, status codes e formato de erro) está no Swagger, em `/api/docs`.

> O GameBug é um ambiente de treino para QA. Jogos, pagamentos e dados são fictícios: não use dados reais.

## Áreas e etapas

O produto é construído por áreas. Cada área ganha a sua página nesta documentação **antes** de ser implementada.

| Etapa | Área                    | O que será documentado                                                                                                                                           |
| ----- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Autenticação            | Login, logout, sessão (tokens, renovação, inatividade, duração máxima), cadastro, confirmação por e-mail, recuperação de senha e caixa de e-mail simulada        |
| 2     | Catálogo                | Listagem, busca, filtros, ordenação, paginação, detalhe do jogo e avaliações                                                                                     |
| 3     | Carrinho e compra       | Carrinho, cupons e promoções, checkout, pagamento simulado e pedidos                                                                                             |
| 4     | Aluguel                 | Períodos, expiração, renovação e bloqueio                                                                                                                        |
| 5     | Assinatura              | Planos, teste grátis, upgrade, downgrade, cancelamento e cruzamentos com compra e aluguel                                                                        |
| 6     | Área do usuário         | Biblioteca, "Jogar", perfil, preferências, avatar e lista de desejos                                                                                             |
| 7     | Tempo real e incidentes | Notificações (sino e toasts) e o comportamento esperado do site durante quedas, manutenção e lentidão: [Notificações e incidentes](09-notificacoes-e-incidentes) |
