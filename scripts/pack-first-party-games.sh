#!/bin/sh
# Build zip packages for first-party games that ship in the Docker image.
set -eu
ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
OUT_DIR="${1:-$ROOT/games/dist}"
mkdir -p "$OUT_DIR"

pack_one() {
  slug="$1"
  src="$ROOT/games/$slug"
  out="$OUT_DIR/$slug.zip"
  if [ ! -f "$src/manifest.json" ] || [ ! -f "$src/index.html" ] || [ ! -f "$src/thumbnail.png" ]; then
    echo "Missing required files in $src" >&2
    exit 1
  fi
  rm -f "$out"
  ( cd "$src" && zip -q -r "$out" . )
  echo "Wrote $out"
}

# Generate a solid 640x360 PNG if a game is missing its thumbnail.
ensure_thumbnail() {
  slug="$1"
  r="$2"
  g="$3"
  b="$4"
  dest="$ROOT/games/$slug/thumbnail.png"
  if [ -f "$dest" ]; then
    return 0
  fi
  python3 - "$dest" "$r" "$g" "$b" <<'PY'
import struct, zlib, sys
from pathlib import Path
dest, r, g, b = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
w, h = 640, 360
row = bytes([0]) + (bytes([r, g, b]) * w)
raw = row * h

def chunk(tag, data):
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
Path(dest).write_bytes(png)
print("generated", dest)
PY
}

ensure_thumbnail snake 34 228 255
ensure_thumbnail brick-breaker 255 225 77
ensure_thumbnail hello-game 34 228 255
ensure_thumbnail connect-four 34 100 220
ensure_thumbnail checkers 180 60 60
ensure_thumbnail chess 100 140 90
ensure_thumbnail neon-brawl 255 80 180
ensure_thumbnail quest-town 80 180 100
ensure_thumbnail godot-hello 70 140 190
ensure_thumbnail card-clash 20 120 70
ensure_thumbnail table-pool 20 90 50
ensure_thumbnail go-fish 30 100 160
ensure_thumbnail uno-duel 200 40 40
ensure_thumbnail dragon-duel 120 40 160
ensure_thumbnail lane-bowling 120 80 40
ensure_thumbnail pitch-soccer 30 120 50
ensure_thumbnail court-tennis 40 140 80
ensure_thumbnail neon-kart 40 180 220
ensure_thumbnail barrel-ascent 200 120 40
ensure_thumbnail nest-siege 90 160 220
ensure_thumbnail outbreak-unit 180 70 48
ensure_thumbnail tide-spirits 20 120 140
ensure_thumbnail crypt-march 120 60 40
ensure_thumbnail word-signal 36 92 186
ensure_thumbnail rails-across 168 96 42
ensure_thumbnail harbor-isles 26 110 150
ensure_thumbnail wonder-duel 176 120 48
ensure_thumbnail mosaic-plaza 32 130 180
ensure_thumbnail twin-cockpit 18 36 72
ensure_thumbnail night-grid 40 20 70

pack_one snake
pack_one brick-breaker
pack_one connect-four
pack_one checkers
pack_one chess
pack_one neon-brawl
pack_one quest-town
pack_one card-clash
pack_one table-pool
pack_one go-fish
pack_one uno-duel
pack_one dragon-duel
pack_one lane-bowling
pack_one pitch-soccer
pack_one court-tennis
pack_one neon-kart
pack_one barrel-ascent
pack_one nest-siege
pack_one outbreak-unit
pack_one tide-spirits
pack_one crypt-march
pack_one word-signal
pack_one rails-across
pack_one harbor-isles
pack_one wonder-duel
pack_one mosaic-plaza
pack_one twin-cockpit
pack_one night-grid
# hello-game / godot-hello are SDK samples — archived from the catalog on boot.

echo "First-party packages in $OUT_DIR"
