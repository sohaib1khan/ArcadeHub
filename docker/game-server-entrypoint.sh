#!/bin/sh
# The game server only reads secrets. The directory is mounted read-only.
set -eu

exec su-exec arcade node /app/dist/index.js
