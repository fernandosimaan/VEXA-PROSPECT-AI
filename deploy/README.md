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
