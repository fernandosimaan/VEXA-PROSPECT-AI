# Deploy no VPS (crm.vexaflows.com)

Arquitetura: container `vexa-crm` (Next.js standalone, porta 3000 interna) atrás do **mesmo Traefik do n8n**, que emite o certificado HTTPS. DNS: registro A `crm` → `2.25.166.228` (Cloudflare, DNS only).

## Primeira instalação
```bash
cd /opt
git clone https://github.com/fernandosimaan/VEXA-PROSPECT-AI.git vexa-prospect-ai
cd vexa-prospect-ai/deploy
bash diagnostico.sh            # descobre rede e certresolver do Traefik do n8n
cp .env.example .env && nano .env   # preencher (ver comentários)
bash atualizar.sh              # build + subir
```

## Atualizar depois de cada etapa
```bash
cd /opt/vexa-prospect-ai/deploy && bash atualizar.sh
```

## Depois do primeiro deploy
1. Supabase → Authentication → URL Configuration → **Site URL** = `https://crm.vexaflows.com` (manter `http://localhost:3000/**` nas Redirect URLs para testes locais).
2. Google Cloud → Credenciais → chave da Places API → **Restrições de aplicativo: Endereços IP** = `2.25.166.228`.
3. Testar: `https://crm.vexaflows.com/login`, login, Dashboard, Configurações (status), Hunter.

## Diagnóstico
- Logs: `docker logs --tail 100 vexa-crm`
- Estado: `cd /opt/vexa-prospect-ai/deploy && docker compose --env-file .env ps`
- Saúde: `curl -s https://crm.vexaflows.com/api/health`

## Backup do banco (auditoria — item 1)
O plano Free do Supabase não tem backup baixável. `deploy/backup.sh` exporta `public`, `private` e `auth` (pg_dump 17 via Docker,
sem instalar nada) para `/opt/vexa-prospect-ai/backups/` (pasta 700, arquivos 600) e mantém os 14 mais recentes.

1. Supabase → **Connect** → **Session pooler** → copie a URL e troque `[YOUR-PASSWORD]` pela senha do banco
   (Project Settings → Database → *Reset database password* se não souber).
2. `nano deploy/.env` → `SUPABASE_DB_URL=postgresql://postgres.ifwgmcwqcvbiswcbzxyi:SENHA@...pooler.supabase.com:5432/postgres`
3. `bash deploy/instalar-backup.sh` — agenda todo dia às 3h e faz um backup de teste na hora. Log: `backups/backup.log`.

Restaurar (num projeto novo ou após um desastre): `docker run --rm -it -v /opt/vexa-prospect-ai/backups:/in postgres:17-alpine pg_restore --no-owner -d "URL_DO_DESTINO" /in/vpa-AAAAMMDD-HHMM.dump`.
Recomendado: copiar periodicamente um arquivo para fora do VPS (Google Drive, computador).

### Cópia automática para o Google Drive (a cada 14 dias)
`deploy/enviar-drive.sh` envia o backup mais recente para a pasta **"Vexa Prospect AI - Backups"** no seu Drive a cada 14 dias
e apaga lá as cópias com mais de 120 dias. Usa o rclone via Docker (nada instalado no VPS) com permissão `drive.file`:
ele só enxerga os arquivos que ele mesmo criou, não o resto do seu Drive.

Antes: o acesso compartilhado do rclone ao Google foi desativado em 2026 (erro 403 `rate_limit_exceeded`). Crie um acesso próprio
(gratuito) no Google Cloud, com a conta dona do Drive: projeto novo → ativar **Google Drive API** → Google Auth Platform
(tela de consentimento, público **Externo**) → **Publicar app** (em teste o acesso expira em 7 dias) → Clientes → **App para computador**
→ guarde o *Client ID* e o *Client secret* (digite-os só no terminal do VPS).

Configuração única (precisa do navegador do seu computador):
1. No **seu computador**, conecte ao VPS com túnel: `ssh -L 53682:localhost:53682 root@IP_DO_VPS`
2. No VPS: `cd /opt/vexa-prospect-ai/deploy && bash configurar-drive.sh` e responda:
   `n` (novo) → nome `drive` → tipo `drive` (Google Drive) → client_id e client_secret: os do seu acesso próprio → scope: **drive.file** →
   service_account_file: Enter → advanced config: `n` → auto config / web browser: `y` → abra no navegador o link
   `http://127.0.0.1:53682/auth?...` exibido, entre com a conta Google e autorize → Shared Drive: `n` → `y` (keep) → `q`.
3. O script agenda a verificação diária (4h30) e já envia uma cópia na hora. Confira a pasta no Drive e o `backups/backup.log`.

Se entrar pelo terminal web da Hostinger (sem túnel): responda `n` em "Use web browser", copie o comando
`rclone authorize "drive" "..."` (Ctrl+Shift+C), rode-o no PowerShell do seu computador (rclone via `winget install Rclone.Rclone`,
PowerShell sem administrador), autorize no navegador e cole o código resultante em `config_token>` (Ctrl+Shift+V).

Enviar fora do ciclo: `bash deploy/enviar-drive.sh --agora`. O token fica em `deploy/rclone/rclone.conf` (600, fora do Git).
