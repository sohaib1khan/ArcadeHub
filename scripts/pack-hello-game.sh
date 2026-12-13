#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/games/hello-game.zip}"
cd "$ROOT/games/hello-game"
rm -f "$OUT"
zip -q -r "$OUT" manifest.json index.html thumbnail.png
echo "Wrote $OUT"
