# Publicar o GameBug na internet

Este guia leva o GameBug de "roda no meu computador" a "está no ar, com HTTPS, num endereço seu". Foi escrito para quem não é desenvolvedor: siga os passos na ordem e copie os comandos.

**O que você vai ter no fim:** um servidor Linux pequeno rodando o site, a API e o banco em contêineres Docker, com um certificado HTTPS que o Caddy (um servidor web) pede e renova sozinho.

**Antes de começar:**

- Tempo: cerca de uma hora, na primeira vez.
- Custo: o servidor (todo mês) e, se quiser, o domínio (todo ano). Há alternativa gratuita para o domínio (passo 2).
- Todo comando "no servidor" é digitado no terminal do servidor, depois de entrar nele por SSH (passo 3). Os comandos "no seu computador" são digitados no seu terminal (no Windows, o PowerShell ou o Git Bash).

---

## 1. Escolher e contratar o servidor (VPS)

Uma VPS é um computador Linux alugado, ligado o tempo todo.

- **Tamanho recomendado:** 2 vCPU e 4 GB de memória RAM. O GameBug roda com menos, mas a primeira montagem (`--build`) fica lenta e pode falhar por falta de memória.
- **Sistema:** **Ubuntu 24.04 LTS**. Os comandos deste guia foram pensados para ele.
- **Opção mais barata: Hetzner**, modelo **CX22** (2 vCPU, 4 GB) ou equivalente. O preço é de poucos euros por mês; consulte o valor atual em hetzner.com/cloud (consultado em dezembro de 2026; confira no site, porque os preços mudam).
- **Alternativas:** DigitalOcean (o plano "Basic" com 2 vCPU e 4 GB) e Contabo (VPS pequena). Qualquer uma serve, desde que seja Linux com Ubuntu 24.04 e um IP próprio.

Ao criar o servidor:

1. Escolha o Ubuntu 24.04 LTS.
2. Se o painel pedir uma chave SSH, cadastre a sua (veja o passo 3). Se pedir só senha, anote a senha de `root` que receberem por e-mail.
3. Anote o **endereço IP** do servidor (quatro números separados por ponto, como `203.0.113.10`).

## 2. Domínio

O HTTPS precisa de um nome (um endereço como `gamebug.meusite.com.br`); não funciona só com o número do IP.

- **Comprar um domínio** barato (Registro.br para `.com.br`, ou qualquer outro registrador). Pode ser um subdomínio de um domínio que você já tenha.
- **Ou usar um subdomínio gratuito**, como o do [DuckDNS](https://www.duckdns.org) (ex.: `meugamebug.duckdns.org`). Crie o nome lá e aponte para o IP do servidor.

Em qualquer caso, **crie um registro do tipo A** que aponte o nome para o IP do servidor. No painel do registrador, algo como: tipo `A`, nome `gamebug` (ou `@` para o domínio inteiro), valor `203.0.113.10`.

A mudança de DNS pode levar de minutos a algumas horas. Para conferir, no seu computador:

```bash
nslookup gamebug.meusite.com.br
```

Quando o resultado mostrar o IP do servidor, siga adiante. Se o DNS ainda não chegou, o certificado do passo 6 falha (veja "Se algo der errado").

## 3. Preparar o servidor

### 3.1 Entrar e criar um usuário sem root

Trabalhar como `root` (administrador total) é arriscado. Crie um usuário comum. Entre como `root` (troque pelo seu IP):

```bash
ssh root@203.0.113.10
```

Crie o usuário `gamebug` e dê a ele o direito de usar `sudo`:

```bash
adduser gamebug
usermod -aG sudo gamebug
```

(O `adduser` pede uma senha e algumas perguntas que podem ficar em branco.)

### 3.2 Chave SSH

A chave SSH substitui a senha no login. **No seu computador**, se você ainda não tem uma, crie:

```bash
ssh-keygen -t ed25519
```

Copie a chave pública para o usuário novo (troque o IP):

```bash
ssh-copy-id gamebug@203.0.113.10
```

Teste: `ssh gamebug@203.0.113.10` deve entrar sem pedir a senha da conta (pode pedir a senha da chave, se você criou uma). Daqui em diante, **use esse usuário**, não o `root`.

### 3.3 Atualizações e firewall

No servidor, já como `gamebug`:

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y ufw unattended-upgrades git curl
```

Firewall: libere só o SSH (22), o HTTP (80) e o HTTPS (443). **Libere o 22 antes de ligar, ou você se tranca para fora.**

```bash
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

O `sudo ufw enable` pergunta `Proceed with operation (y|n)?`: responda `y`, mas só depois de ter liberado a porta 22 (as linhas acima).

Atualizações de segurança automáticas:

```bash
sudo dpkg-reconfigure -plow unattended-upgrades
```

(Responda "Sim" na tela que abrir.)

### 3.4 Instalar o Docker

Use a instalação oficial, que está em <https://docs.docker.com/engine/install/ubuntu/> (método "Install using the apt repository"). Resumo do que a página manda fazer, para o Ubuntu 24.04; **se a página oficial estiver diferente, vale a página**:

```bash
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

Deixe o seu usuário usar o Docker sem `sudo` e confira:

```bash
sudo usermod -aG docker gamebug
```

Saia e entre de novo (`exit`, depois `ssh gamebug@...`), e teste:

```bash
docker run --rm hello-world
docker compose version
```

## 4. Trazer o código

O repositório é **privado** no GitHub. Para o servidor poder baixá-lo, use uma **deploy key somente leitura**: uma chave que só serve para ler este repositório.

No servidor, crie a chave (sem senha, apenas aperte Enter nas perguntas):

```bash
ssh-keygen -t ed25519 -f ~/.ssh/gamebug_deploy -C "deploy gamebug"
cat ~/.ssh/gamebug_deploy.pub
```

Copie o texto que o `cat` mostrou. No GitHub: repositório GameBug, **Settings**, **Deploy keys**, **Add deploy key**. Dê um título (ex.: `vps`), cole a chave e **deixe "Allow write access" desmarcado** (somente leitura).

De volta ao servidor, diga ao SSH para usar essa chave com o GitHub:

```bash
cat >> ~/.ssh/config <<'CFG'
Host github.com
  IdentityFile ~/.ssh/gamebug_deploy
  IdentitiesOnly yes
CFG
chmod 600 ~/.ssh/config
```

Clone o código (na primeira vez o SSH pergunta se confia no GitHub: responda `yes`):

```bash
git clone git@github.com:matheus-peyerl/GameBug.git
cd GameBug
```

Todos os comandos dos próximos passos são digitados **dentro dessa pasta** (`~/GameBug`).

## 5. Configurar

O modo publicação lê um arquivo `.env` na pasta do projeto. Há um modelo pronto:

```bash
cp .env.production.example .env
```

**Gere os segredos** (cada comando dá um valor aleatório diferente; rode três vezes e guarde os resultados):

```bash
openssl rand -hex 32
```

Abra o arquivo para editar (`nano .env`; salve com Ctrl+O, Enter, e saia com Ctrl+X) e ajuste:

| Variável            | O que colocar                                                                                               |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| `DOMAIN`            | O nome do passo 2, **sem** `https://` (ex.: `gamebug.meusite.com.br`). Os links dos e-mails usam este nome  |
| `ACME_EMAIL`        | Seu e-mail, para avisos do certificado (opcional)                                                           |
| `POSTGRES_PASSWORD` | Um valor aleatório (o primeiro `openssl`)                                                                   |
| `DATABASE_URL`      | `postgresql://gamebug:<a mesma senha>@db:5432/gamebug`. **A senha tem que ser igual à `POSTGRES_PASSWORD`** |
| `SECRET_KEY`        | Um valor aleatório (o segundo `openssl`)                                                                    |
| `ADMIN_PASSWORD`    | A senha do painel admin (o terceiro `openssl`, ou uma senha sua com 8 caracteres ou mais)                   |

Deixe o resto como está. Os limites de requisição já vêm ajustados: `RATE_LIMIT_PER_MINUTE=6000` (limite geral por IP) e `RATE_LIMIT_LOGIN_PER_MINUTE=600` (login, cadastro e recuperação de senha).

**Guarde uma cópia do `.env` num lugar seguro** (um gerenciador de senhas, por exemplo). Sem a `SECRET_KEY` e a `ADMIN_PASSWORD`, você perde o acesso de administrador.

**Se sobrar algum valor de exemplo, a API se recusa a subir** (de propósito): ela não aceita `TROQUE` na `SECRET_KEY` nem na `ADMIN_PASSWORD`, nem a senha `gamebug` dentro da `DATABASE_URL`.

## 6. Subir o site

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build
```

A primeira vez demora alguns minutos (o Docker monta as imagens). Quando voltar o prompt, veja o estado:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
```

Todos os serviços (`caddy`, `web`, `api`, `db`) devem aparecer como em execução (`running`/`healthy`). O Caddy pede o certificado HTTPS sozinho nos primeiros segundos.

**O que acontece quando a API sobe:** o contêiner da API primeiro aplica as migrações do banco (`prisma migrate deploy`: cria ou atualiza as tabelas) e só depois liga a API. Se uma migração falhar, a API não sobe. Se a configuração for inválida (por exemplo, uma senha de exemplo ainda no `.env`), a API **também não sobe**, mas, por causa da ordem, as migrações já foram aplicadas antes da recusa; o contêiner tenta de novo sozinho. Veja o motivo nos logs (passo 9).

### Está no ar? Confira esta lista

Abra no navegador (troque pelo seu domínio):

- [ ] `https://SEU-DOMINIO/` abre o site, com o **cadeado** (HTTPS válido, sem aviso de certificado).
- [ ] `https://SEU-DOMINIO/api/health` mostra um texto com `ok`.
- [ ] Login do usuário `qa_user` (senha `gamebug123`, ou a de `TEST_USERS_PASSWORD`) funciona.
- [ ] `https://SEU-DOMINIO/api/docs` abre o Swagger.
- [ ] `https://SEU-DOMINIO/admin` abre o painel admin, e o login com `admin` e a sua `ADMIN_PASSWORD` funciona.

**Teste automático (opcional, recomendado).** O script `smoke-prod.sh` faz essas conferências e mais algumas (cookie seguro do admin, link `https` no e-mail de cadastro, limite de requisições). Rode no servidor:

```bash
set -a; . ./.env; set +a; ./scripts/smoke-prod.sh https://SEU-DOMINIO
```

Ele termina com `smoke-prod OK`. **Atenção:** o último passo estoura **de propósito** o limite de login do IP de onde você rodou, que fica **bloqueado por até 1 minuto**. Se você rodar o script do mesmo IP com que está testando o site no navegador, espere um minuto antes de logar.

## 7. Atualizar depois de uma nova versão

No servidor, dentro de `~/GameBug`:

```bash
git pull
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build
```

O Docker só refaz o que mudou. **As migrações do banco rodam sozinhas** quando a API sobe (veja o passo 6): você não precisa fazer nada além do comando acima. **Faça um backup antes de atualizar** (passo 8): é a rede de proteção se algo sair errado.

## 8. Backup

O backup é um arquivo compactado com o conteúdo do banco (contas, pedidos, sessões). Rode no servidor, dentro de `~/GameBug`:

```bash
COMPOSE_FILES="docker-compose.yml docker-compose.prod.yml" ./scripts/backup.sh
```

Ele cria `backups/gamebug-AAAA-MM-DD-HHMMSS.sql.gz`.

### Agendar todo dia

Use o cron do seu usuário. Abra a agenda com `crontab -e` (escolha `nano` se perguntar) e acrescente esta linha, que faz um backup todo dia às 3h da manhã e guarda o resultado em `backup.log`:

```cron
0 3 * * * cd /home/gamebug/GameBug && COMPOSE_FILES="docker-compose.yml docker-compose.prod.yml" ./scripts/backup.sh >> backups/backup.log 2>&1
```

(Se o seu usuário não for `gamebug`, troque o caminho.) Os arquivos antigos **não** são apagados sozinhos: de tempos em tempos, apague os mais velhos (`ls backups/`, depois `rm backups/<arquivo>`).

### Copiar para fora do servidor

Backup que fica só no servidor some junto com ele. **Copie os arquivos para o seu computador**, de vez em quando ou agendado. No seu computador (troque IP e destino):

```bash
scp -r gamebug@203.0.113.10:GameBug/backups ./backups-gamebug
```

O `rsync -av gamebug@203.0.113.10:GameBug/backups/ ./backups-gamebug/` faz o mesmo e só copia o que for novo.

### Voltar um backup

**Isto apaga o banco atual** (tudo o que foi feito depois do backup se perde). No servidor:

```bash
COMPOSE_FILES="docker-compose.yml docker-compose.prod.yml" ./scripts/restore.sh backups/gamebug-AAAA-MM-DD-HHMMSS.sql.gz --sim
```

Sem o `--sim` no fim, o script não faz nada (é a trava de segurança). A API fica parada durante a restauração.

## 9. Se algo der errado

**Ver o que está acontecendo (logs):**

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml logs --tail 100 api
docker compose -f docker-compose.yml -f docker-compose.prod.yml logs --tail 100 caddy
```

Troque `api`/`caddy` por `web` ou `db` para ver os outros. Acrescente `-f` para acompanhar ao vivo (Ctrl+C sai).

**Reiniciar um serviço** (exemplo: a API):

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml restart api
```

**Problemas comuns:**

- **O navegador mostra erro de certificado, ou o site não abre:** quase sempre o **DNS ainda não propagou** (o nome ainda não aponta para o IP do servidor), ou as portas 80 e 443 estão fechadas. Confira com `nslookup SEU-DOMINIO`, com `sudo ufw status` e com os logs do `caddy`. O Caddy tenta de novo sozinho; quando o DNS chegar, o certificado sai em instantes. Se ficar preso, `restart caddy`.
- **A API reinicia sem parar:** olhe os logs da `api`. Costuma ser um valor de exemplo que sobrou no `.env`, uma senha do banco diferente entre `POSTGRES_PASSWORD` e `DATABASE_URL`, ou uma migração que falhou.
- **Mudei a senha do banco no `.env` e a API não conecta:** o banco guarda a senha da **primeira** subida. Mudar o `.env` depois não muda a senha do banco que já existe.
- **O servidor ficou sem espaço:** `df -h` mostra o disco; apague backups velhos e rode `docker system prune` (apaga imagens não usadas; não apaga o banco).
- **O banco foi corrompido ou apagado por engano:** restaure o último backup (passo 8, "Voltar um backup").

## 10. Segurança do dia a dia

- **Nunca use o `.env` de exemplo** em produção, nem publique o seu `.env` em lugar nenhum (ele está no `.gitignore` e deve ficar só no servidor e na sua cópia segura).
- **Troque a senha do admin** sempre que alguém que a conheça sair do projeto: mude `ADMIN_PASSWORD` no `.env` e rode o comando do passo 6 de novo.
- **O gabarito dos bugs fica só no painel admin.** O repositório é privado justamente por isso: nunca o torne público nem copie documentos do admin para a página pública.
- **Mantenha o servidor atualizado:** o `unattended-upgrades` cuida dos patches de segurança; de vez em quando, rode `sudo apt update && sudo apt upgrade -y` e reinicie o servidor se ele pedir.
- **Cuide dos backups** (passo 8), principalmente a cópia fora do servidor.
- **O site é de treino:** jogos, pagamentos e dados são fictícios. Quem usa não deve digitar dados reais, e o aviso no rodapé lembra isso.
- **Sessões de teste antigas são apagadas sozinhas:** sessões sem uso há 7 dias saem do banco com todos os dados delas. As contas cadastradas ficam.
- **Existe um limite de requisições por IP** (6000 por minuto no geral e 600 por minuto nas rotas de login e cadastro). Quem passa recebe o erro 429 com `Retry-After`. Se uma turma inteira treinar atrás do mesmo IP, aumente `RATE_LIMIT_PER_MINUTE` e `RATE_LIMIT_LOGIN_PER_MINUTE` no `.env` e rode o comando do passo 6 de novo.
