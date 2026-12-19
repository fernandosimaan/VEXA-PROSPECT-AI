#!/usr/bin/env bash
# Configuração única do Google Drive para o rclone (interativa) + agenda o envio a cada 14 dias.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$DIR/rclone" && chmod 700 "$DIR/rclone"
echo "== Configurando o Google Drive (siga as instruções do deploy/README.md) =="
# --network host: permite autorizar pelo navegador do seu computador via túnel SSH (porta 53682)
docker run --rm -it --network host -v "$DIR/rclone:/config/rclone" rclone/rclone config
chmod 600 "$DIR/rclone/rclone.conf" 2>/dev/null || true
chmod +x "$DIR/enviar-drive.sh"
LINE="30 4 * * * $DIR/enviar-drive.sh >> $DIR/../backups/backup.log 2>&1"
( crontab -l 2>/dev/null | grep -v "vexa-prospect-ai/deploy/enviar-drive.sh" || true; echo "$LINE" ) | crontab -
echo "Agendado (verifica todo dia 4h30, envia a cada 14 dias): $LINE"
echo "Enviando o backup mais recente agora para testar..."
"$DIR/enviar-drive.sh" --agora
