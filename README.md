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

Open http://127.0.0.1:3000 — or from another device on your network, `http://<this-machine-lan-ip>:3000`.

On a fresh database you get a setup wizard for the owner account and site name. After that, use Sign in.

Stop:

```bash
docker compose down
```

## Ports

| Service      | Default host port | Binding |
| ------------ | ----------------- | ------- |
| Web app      | 3000              | all interfaces (LAN OK) |
| Game server  | 2567              | all interfaces (LAN OK) |
| Postgres     | 5432              | localhost only |

Change ports in `.env` if something else is already using them. Keep `COOKIE_SECURE=false` for plain HTTP / LAN.

When you open the site via a LAN IP, multiplayer automatically points Colyseus at `http://<that-ip>:2567` (loopback defaults are rewritten for private hosts).

Keep `COOKIE_SECURE=false` for LAN HTTP. If that flag is `true`, Helmet also enables HSTS / `upgrade-insecure-requests`, and browsers will try `https://192.168.x.x` (blank page) even though `curl http://…` still works.

## Health checks

```bash
docker compose ps
curl -fsS http://127.0.0.1:3000/health
curl -fsS http://127.0.0.1:2567/health
```

## Nginx (public HTTPS)

Use the sample config in [`deploy/nginx.conf.example`](deploy/nginx.conf.example):

1. Proxy the site to `127.0.0.1:3000` and Colyseus to `127.0.0.1:2567` (often a `gs.` subdomain).
2. Set `COOKIE_SECURE=true` in `.env` and recreate the app container.
3. In **Admin → Settings**, set Public URL, Game-files origin, and Game server URL to the HTTPS origins nginx serves (not `127.0.0.1`).

## Notes

- Never commit `.env`. Only `.env.example` belongs in git.
- App data and crypto keys live in the `arcade_data` Docker volume. Back that up with the database volume (`pg_data`) if you care about a restore.
- `trustProxy` is enabled so `X-Forwarded-Proto` / `X-Forwarded-Host` from nginx are honored.
