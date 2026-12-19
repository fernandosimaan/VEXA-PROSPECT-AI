#!/usr/bin/env bash
# Envia o backup mais recente para o Google Drive a cada 14 dias (rclone via Docker; nada instalado no VPS).
# Roda todo dia pelo cron, mas só envia se o último envio tiver 14 dias ou mais (marcador em backups/.ultimo-envio-drive).
# Acesso ao Drive com escopo "drive.file": o rclone só enxerga os arquivos que ele mesmo criou.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
BK="$DIR/../backups"
CONF="$DIR/rclone"
MARK="$BK/.ultimo-envio-drive"
REMOTE="${DRIVE_REMOTE:-drive}"
FOLDER="${DRIVE_FOLDER:-Vexa Prospect AI - Backups}"
EVERY_DAYS="${DRIVE_EVERY_DAYS:-14}"
KEEP_DAYS="${DRIVE_KEEP_DAYS:-120}"   # no Drive, apaga cópias com mais de ~4 meses

[ -f "$CONF/rclone.conf" ] || { echo "[drive] rclone não configurado (rode: bash deploy/configurar-drive.sh)" >&2; exit 1; }
if [ "${1:-}" != "--agora" ] && [ -f "$MARK" ] && [ -z "$(find "$MARK" -mtime +"$((EVERY_DAYS - 1))" 2>/dev/null)" ]; then
  echo "[drive] $(date '+%F %T') ainda não completou $EVERY_DAYS dias desde o último envio"; exit 0
fi
LATEST="$(ls -1t "$BK"/vpa-*.dump 2>/dev/null | head -1 || true)"
[ -n "$LATEST" ] || { echo "[drive] nenhum backup em $BK" >&2; exit 1; }

run() { docker run --rm --network host -v "$CONF:/config/rclone" -v "$BK:/data:ro" rclone/rclone "$@"; }
run copy "/data/$(basename "$LATEST")" "$REMOTE:$FOLDER" --drive-scope drive.file
run delete "$REMOTE:$FOLDER" --min-age "${KEEP_DAYS}d" --include "vpa-*.dump" --drive-scope drive.file || true
touch "$MARK"
echo "[drive] $(date '+%F %T') ok: $(basename "$LATEST") enviado para \"$FOLDER\""
