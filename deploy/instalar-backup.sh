#!/usr/bin/env bash
# Agenda deploy/backup.sh todo dia às 3h (horário do servidor) no crontab do usuário atual. Pode rodar de novo sem duplicar.
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
LINE="0 3 * * * $DIR/backup.sh >> $DIR/../backups/backup.log 2>&1"
mkdir -p "$DIR/../backups" && chmod 700 "$DIR/../backups"
chmod +x "$DIR/backup.sh"
( crontab -l 2>/dev/null | grep -v "vexa-prospect-ai/deploy/backup.sh" || true; echo "$LINE" ) | crontab -
echo "Agendado: $LINE"
echo "Rodando um backup agora para testar..."
"$DIR/backup.sh"
