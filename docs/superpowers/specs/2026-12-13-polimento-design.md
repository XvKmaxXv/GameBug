# Polimento final (design)

Base: `main` em f65b9f4, com as Etapas 0 a 9.

## 1. Intenção

O Matheus decidiu, em 2026-12-13, que o GameBug **não será publicado** por enquanto: ele vai usar o site localmente. O polimento é o **último trabalho** do projeto. Depois dele, o Matheus testa o site como produto acabado.

Estas pendências foram acumuladas nas revisões das Etapas 0 a 9, nas memórias `gamebug-etapaN-pendencias`. O polimento resolve as que importam para quem treina localmente.

## 2. Critério de triagem (escolha do Claude)

| Faixa | O quê | Decisão |
|---|---|---|
| **A** | Afeta o `qa_user` (o oráculo), o que o testador vê na tela ou o contrato (Swagger e docs contra o comportamento) | Fazer |
| **B** | Robustez no uso local: corrida que dá 500 ou dado errado, ordenação errada, mensagens em inglês | Fazer |
| **C** | Qualidade dos testes internos: esperas fixas que podem falhar, testes fracos ou duplicados, lacunas citadas | Fazer as listadas |
| **D** | Só de publicação ou de CI, desempenho sem sintoma, escolhas semânticas padrão, efeitos colaterais que só existem com um bug plantado ligado | **Não fazer**; a lista fica na seção 5 |

## 3. Regras

- **Os bugs plantados não mudam** (CLAUDE.md, regra 1). Um item que só aparece com um bug ligado é da faixa D. Na dúvida, o item fica de fora e vai para o relatório.
- **Antes de corrigir, confirmar que o problema ainda existe.** Muitas pendências são antigas e podem já ter sido resolvidas por outra etapa. Item já resolvido: anotar e seguir.
- Mudança de comportamento leva teste primeiro. Se o comportamento estiver documentado em `docs/produto/`, a doc e o código têm de concordar; se a doc mudar, é para descrever o comportamento correto.
- O local não muda de jeito de usar: `docker compose up` igual, sem variáveis novas obrigatórias.
- Se um item custar mais de cerca de 45 minutos, ou pedir uma decisão de produto, ele sai da lista e vai para o relatório.

## 4. O que entra

Os itens estão agrupados por área, um grupo por task do plano. A lista exata, com a origem de cada item, está no plano (`docs/superpowers/plans/2026-12-13-polimento.md`).

1. **API: contrato e validação.** Mensagens do Zod em inglês, filtros vazios, Swagger incompleto (401, enums, exemplos), variáveis de ambiente mal validadas, DTOs copiados à mão.
2. **API: dados e corridas.** Ordenação por número em texto (GB-10000, AS-9999), corridas reset × leitura, avaliação simultânea, o `volta` com `\`, tokens de renovação usados, a ordem da caixa de e-mail, o tempo do alcance da assinatura, os restos de um cancelamento pendente, os limites do upload.
3. **Web: catálogo, compra, aluguel e assinatura.** URLs inválidas em /jogos, o detalhe por id, o contador do comentário, a acessibilidade do carrossel, do painel de filtros e do slider, datas sem fuso, o painel de aluguel, o calendário, o histórico de cobranças, a posição do selo do plano, os "Tentar de novo".
4. **Web: área do usuário e tempo real.** A troca de jogo na PlayPage, o `recarregar` que desloga, a lista de desejos com dois arrastes, o perfil (input de arquivo, erro antigo, contador da bio), a paginação do histórico, o Esc do sino, o banner de manutenção, "Minha sessão", o aviso de expiração em /cadastro e /esqueci-senha, a página `/docs` duplicada.
5. **nginx e docs.** `/api` sem barra, o `detail` do 413, as tabelas de erros nos docs de produto, as notas do doc 09, o gabarito do aluguel, a seed por versão do catálogo.
6. **Testes internos.** Esperas fixas trocadas por `waitFor`/sinais, testes duplicados e fracos, as lacunas listadas.

## 5. O que fica de fora (faixa D)

- **CI do GitLab** (openssl, `workflow:rules`, runner privilegiado): o projeto roda localmente.
- **Só de publicação:**
  - CSP do site e Caddy;
  - os detalhes do `restore.sh`;
  - o redirect de http para https em porta não padrão;
  - `prisma migrate` antes da validação do env;
  - credenciais repetidas em `POSTGRES_*` e na `DATABASE_URL`;
  - migrações sem backfill;
  - o tempo do login que revela se a conta existe.
- **Desempenho sem sintoma:** `vigentes()`, cerca de 3 queries por requisição, `incidents.current` 2 vezes.
- **Escolhas padrão:** a Idempotency-Key com corpo diferente, o `$connect` ansioso no boot.
- **Efeitos que só existem com um bug ligado:** o carrinho retido, o contador máximo, o `CONFIRM_SLOW` no "Salvar cartão", o `APPLY_QUIET`, o `CAT_AVALIACOES_LENTAS`, o 500 no refresh sob `INC_STATUS_500`.
- **Dev apenas:** a listagem chamada 2 vezes no StrictMode.
- **CHECK sem teto no relógio:** pede migração, e nenhum sintoma foi visto.
