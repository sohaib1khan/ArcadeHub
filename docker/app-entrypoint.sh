#!/bin/sh
# Prepare the data volume, apply database migrations, then run the API
# as the unprivileged arcade user.
set -eu

mkdir -p /data/secrets /data/games /data/uploads /data/avatars /data/videos
chown -R arcade:arcade /data
chmod 700 /data/secrets

# Prisma needs DATABASE_URL. Prefer an explicit value; otherwise build one
# from the separate PG* fields. Hex passwords from .env.example are URL-safe.
if [ -z "${DATABASE_URL:-}" ]; then
  if [ -z "${PGHOST:-}" ] || [ -z "${PGUSER:-}" ] || [ -z "${PGPASSWORD:-}" ] || [ -z "${PGDATABASE:-}" ]; then
    echo "Database settings are incomplete."
    exit 1
  fi
  export PGPORT="${PGPORT:-5432}"
  DATABASE_URL="$(
    node -e 'const u=encodeURIComponent(process.env.PGUSER); const p=encodeURIComponent(process.env.PGPASSWORD); process.stdout.write(`postgresql://${u}:${p}@${process.env.PGHOST}:${process.env.PGPORT}/${process.env.PGDATABASE}`)'
  )"
  export DATABASE_URL
fi

cd /app
su-exec arcade ./node_modules/.bin/prisma migrate deploy --schema=./prisma/schema.prisma
exec su-exec arcade node /app/dist/index.js
