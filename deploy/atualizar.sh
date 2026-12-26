#!/usr/bin/env bash
# Atualiza o CRM no VPS: baixa o código, reconstrói a imagem e reinicia sem derrubar o n8n.
set -euo pipefail
cd "$(dirname "$0")/.."
git pull --ff-only
# Versão do build = commit atual: abas abertas de uma versão anterior recarregam sozinhas (D-104).
NEXT_DEPLOYMENT_ID="$(git rev-parse --short HEAD)"
export NEXT_DEPLOYMENT_ID
cd deploy
test -f .env || { echo "Crie deploy/.env a partir de deploy/.env.example"; exit 1; }
docker compose --env-file .env build
docker compose --env-file .env up -d
docker image prune -f >/dev/null
sleep 8
docker compose --env-file .env ps
echo "Teste: curl -sI https://$(grep ^CRM_DOMAIN= .env | cut -d= -f2)/login | head -1"
