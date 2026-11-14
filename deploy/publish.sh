#!/usr/bin/env bash
# Veröffentlicht die Webseite: kopiert den Git-Ordner nach /var/www/double-in.
# Aufruf auf dem Server:  cd ~/apps/double-in-website && git pull && bash deploy/publish.sh
#
# Es wird NIE etwas auf dem Server gelöscht (kein --delete), und api/config.php
# (Passwort) liegt nur dort und ist nicht im Repo. Die Termine liegen in
# /var/www/double-in-data und sind von Updates komplett getrennt.
set -euo pipefail

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="/var/www/double-in"

command -v rsync >/dev/null || { echo "rsync fehlt: sudo apt install -y rsync"; exit 1; }

rsync -rlt --chmod=D755,F644 \
  --exclude '.git' --exclude '.gitignore' --exclude '.vscode' --exclude 'work' \
  --exclude 'deploy' --exclude 'README.md' --exclude 'LICENSE' --exclude 'REDIRECTS.txt' \
  --exclude 'ANLEITUNG-KALENDER.md' \
  --exclude 'api/config.php' \
  "$SRC"/ "$DEST"/

echo "Fertig: $DEST ist aktuell."
