# Segurança do GameBug

Revisão feita em 2026-12-18 contra o OWASP Top 10 e o ASVS. Os bugs do catálogo são propositais e ficam fora desta lista: aqui vale o comportamento sem bug e o isolamento entre sessões.

## O que está em vigor

| Área              | Como está                                                                                                                                                                    |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Senhas            | scrypt com o custo do OWASP (N=2^14, r=8, p=5), sal de 16 bytes e comparação em tempo constante. Hash antigo é regravado no login certo                                      |
| Tokens            | Acesso: JWT HS256 com algoritmo fixo. Renovação: aleatória (32 bytes), guardada só como sha256, trocada a cada uso, com detecção de reuso                                    |
| Cookies           | `HttpOnly` e `SameSite=Strict`; `Secure` em produção. O cookie de renovação só vai para `/api/auth` e o do admin só para `/api/admin`                                        |
| Admin             | Senha comparada em tempo constante, 5 tentativas erradas por IP por minuto, token próprio de 8 horas, revogado no logout. As docs do admin exigem login                      |
| Entrada de dados  | Zod em todas as rotas (422), Prisma sem SQL montado com texto, corpo JSON limitado a 100 KB (413)                                                                            |
| Upload do avatar  | Tipo conferido pelos bytes do arquivo (PNG, JPEG, WebP), tamanho limitado, servido com o tipo detectado e `nosniff`                                                          |
| Isolamento        | Pedidos, carrinho, aluguéis e demais dados filtrados pela sessão; testes internos de vazamento entre sessões                                                                 |
| Cabeçalhos        | API: helmet (CSP, `nosniff`, `X-Frame-Options` e outros). Site: CSP sem script de fora nem inline, `Permissions-Policy`, `Referrer-Policy`. HSTS no Caddy, fora de localhost |
| Links dos e-mails | Montados com `PUBLIC_ORIGIN` (obrigatória em produção), nunca com o `Origin`/`Host` que o cliente manda                                                                      |
| Redirecionamento  | O "voltar para" do login só aceita caminhos do próprio site                                                                                                                  |
| Logs              | `authorization`, `cookie` e `set-cookie` ocultos                                                                                                                             |
| Infraestrutura    | API em container sem root; banco fora da internet; porta local só em 127.0.0.1; segredos de exemplo recusados em produção                                                    |
| Dependências      | `pnpm audit` limpo em produção, fora a exceção abaixo; pnpm 10 só roda scripts de instalação dos pacotes liberados                                                           |

## Riscos aceitos

| Risco                                                           | Por que fica                                                                                                                                            |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Caixa de e-mail aberta a qualquer pessoa                        | É o produto: o site nunca envia e-mail de verdade e os dados são fictícios. Quem lê a caixa de um endereço pode confirmar a conta e trocar a senha dela |
| Código de 6 dígitos sem limite de tentativas por código         | Com a caixa aberta, adivinhar o código não dá acesso a nada além do que ler a caixa já dá. O limite de login por IP vale para essas rotas               |
| Cadastro diz "Este e-mail já está cadastrado."                  | Regra do produto (doc 02). Com isso, o tempo de resposta do login também não esconde quais e-mails existem                                              |
| Limites altos no modo publicação (6000 e 600 por minuto por IP) | Suítes de teste em paralelo atrás do mesmo IP precisam passar. As senhas dos usuários de teste já são públicas                                          |
| `zod` 3 (alerta alto: memória com coleções enormes)             | A correção exige migrar para o zod 4. O corpo JSON tem limite de 100 KB e as listas têm máximo, então a entrada não chega ao tamanho do ataque          |
| `vitest` 3 (alertas moderados do mocker)                        | Só afetam o servidor do modo navegador e da interface do vitest, que o projeto não usa. A correção exige o vitest 4                                     |
| `style-src 'unsafe-inline'` na CSP do site                      | O Radix injeta `<style>` nos diálogos. Scripts continuam só do próprio site, o que é o que barra XSS                                                    |

## Como conferir

- `corepack pnpm audit --prod`: só a exceção do zod.
- `./scripts/smoke.sh`: confere CSP e `Permissions-Policy` nas páginas do site.
- `./scripts/smoke-prod.sh https://<domínio>`: confere o HSTS no domínio publicado.
