# ArcadeHub

Self-hosted members-only web arcade. Browse games as a visitor; play, chat, and leaderboards need an approved account.

**Maintainer:** [Sohaib Khan](https://github.com/sohaib1khan)  
**Repo:** https://github.com/sohaib1khan/ArcadeHub

## Requirements

- Docker and Docker Compose
- A free host port (default `3000`)

## Run

```bash
cp .env.example .env
```

Open `.env` and set `POSTGRES_PASSWORD` to a long password. Then:

```bash
docker compose up -d --build
```

Open http://127.0.0.1:3000

On a fresh database you get a setup wizard for the owner account and site name. After that, use Sign in.

Stop:

```bash
docker compose down
```

## Ports

| Service      | Default host port |
| ------------ | ----------------- |
| Web app      | 3000              |
| Game server  | 2567              |
| Postgres     | 5432 (localhost only) |

Change ports in `.env` if something else is already using them.

## Health checks

```bash
docker compose ps
curl -fsS http://127.0.0.1:3000/health
curl -fsS http://127.0.0.1:2567/health
```

## Notes

- Never commit `.env`. Only `.env.example` belongs in git.
- App data and crypto keys live in the `arcade_data` Docker volume. Back that up with the database volume (`pg_data`) if you care about a restore.
- Behind HTTPS (reverse proxy), set `COOKIE_SECURE=true` on the app service.
