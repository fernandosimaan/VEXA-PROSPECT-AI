#!/usr/bin/env bash
# Backup do banco do Vexa Prospect AI (plano Free do Supabase não tem backup baixável).
# Exporta os esquemas public, private e auth para /opt/vexa-prospect-ai/backups e mantém os 14 mais recentes.
# Usa a imagem oficial postgres:17 (mesma versão do Supabase) — não instala nada no VPS.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
DEST="${BACKUP_DIR:-$DIR/../backups}"
KEEP="${BACKUP_KEEP:-14}"
DB_URL="$(grep -E '^SUPABASE_DB_URL=' "$DIR/.env" | head -1 | cut -d= -f2-)"
[ -n "$DB_URL" ] || { echo "[backup] SUPABASE_DB_URL vazio em deploy/.env" >&2; exit 1; }
mkdir -p "$DEST" && chmod 700 "$DEST"
NAME="vpa-$(date +%Y%m%d-%H%M).dump"
FILE="$DEST/$NAME"
# URL vai por variável de ambiente (não aparece na lista de processos do servidor)
PGURL="$DB_URL" NAME="$NAME" docker run --rm --network host -e PGURL -e NAME -v "$DEST:/out" postgres:17-alpine \
  sh -c 'pg_dump "$PGURL" --format=custom --no-owner --no-privileges -n public -n private -n auth -f "/out/$NAME"'
chmod 600 "$FILE"
SIZE=$(du -h "$FILE" | cut -f1)
# mantém só os mais recentes
ls -1t "$DEST"/vpa-*.dump 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm -f
echo "[backup] $(date '+%F %T') ok: $(basename "$FILE") ($SIZE); guardados: $(ls -1 "$DEST"/vpa-*.dump | wc -l)"
