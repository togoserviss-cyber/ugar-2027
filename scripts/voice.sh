#!/bin/sh
# Перезаписать озвучку: scripts/voice.sh путь/к/v5_5_ru.pt
set -e
npx tsx --conditions=react-server scripts/lines.ts /tmp/lines.json
python3 scripts/voice.py "$1" /tmp/lines.json public/voice src/lib/voice.json
