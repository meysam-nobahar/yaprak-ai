# Deploying YAPRAK AI Studio

## Option A: one container (Runflare and other Dockerfile-based hosts)

The `Dockerfile` in the repo root builds the website and runs the API, which also serves the website. One service, port **80** (override with the `PORT` variable).

- Environment: `NODE_ENV=production`, `JWT_SECRET` (32+ chars), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CORS_ORIGIN=https://your-domain`. (`HOST`, `PORT`, `DATA_DIR`, `WEB_DIR` are preset in the image.)
- Persistent disk (volume) mounted at `/data`. Without it every deploy loses the database and uploads.
- Run a single instance only (the database is one JSON file).
- Sign-up uses SMS codes. In sms.ir create a verification template, then enter the API key, template id and line number in Admin > Settings > Sign-in & SMS (or set `SMSIR_*`). Until then no code is delivered, so customers cannot sign up. While it is not configured, codes are only written to the server log.

## Option B: two containers with docker compose

```bash
cp .env.example .env      # fill JWT_SECRET, ADMIN_PASSWORD, PUBLIC_URL and API keys
docker compose up -d --build
```

The app is served on port 8080 (`WEB_PORT`). Put an HTTPS reverse proxy (Caddy, Traefik, Cloudflare) in front of it.

- `web` (nginx) serves the built React app and proxies `/api`, `/files`, `/images` to `api`.
- `api` keeps its database, uploads and generated images in the `yaprak-data` volume. Back this volume up.
- Admin login: `ADMIN_EMAIL` / `ADMIN_PASSWORD` at `/admin/login`. The OpenRouter key, models and the prompt are editable in Admin > Settings; keys set there are stored in the data volume.
- All AI (images, chat, room analysis) goes through OpenRouter. Add credits at openrouter.ai and paste one key in Admin > Settings > OpenRouter (or set `OPENROUTER_API_KEY`); choose the models there from the curated list. The key is stored in the data volume.
- Local development: see `yaprak-api/README.md` and `yaprak-studio/README.md`.

## Bale bot (Admin > Settings > Bots)
1. In Bale, ask `BotFather` to create a bot; copy its token.
2. Paste the token in the Bots tab and save (it is stored encrypted in the data volume; it is encrypted with `MESSAGING_SECRET_KEY`, or `JWT_SECRET` when that is not set, so changing either one means entering the token again).
3. Press "Connect": the server checks the token, reads the bot's username and registers the webhook `https://<your domain>/api/bot/bale/<secret>`. Bale only calls HTTPS addresses (ports 443 or 88), and sends no secret header, so the secret is part of the address. Set `PUBLIC_BASE_URL` if the app sits behind a proxy that hides its public address.
4. Outside production nothing is really sent (`MESSAGING_DRY_RUN` defaults to true there); set `MESSAGING_DRY_RUN=false` to try it for real in development.

## Option C: ArvanCloud Abrak (one Ubuntu server, self-updating)

Files in `deploy/abrak/`: `docker-compose.yml` (app + Caddy for automatic HTTPS), `Caddyfile`, `setup.sh` (one-time), `yaprak.sh` (the `yaprak` helper).

1. Create an Abrak with Ubuntu 24.04 (e.g. eco-small3: 1 CPU, 3 GB, 30 GB) and a public IPv4. Point the domain's A record at it.
2. On the server: `sudo bash setup.sh` (fetch it with `curl -O https://raw.githubusercontent.com/...` is not possible for a private repo, so copy it with `scp` or paste it). It installs Docker with ArvanCloud's registry mirror, a firewall, swap, unattended security updates, creates a read-only GitHub deploy key (add it under repo → Settings → Deploy keys), clones the repo to `/opt/yaprak`, asks for the domain / admin / `JWT_SECRET`, and deploys the newest release.
3. Data lives in `/srv/yaprak/data` (bring Runflare's `/data` there, then `yaprak restart`).

Automatic: a new git tag `v*` is deployed within 15 minutes (backup first, health check after, automatic rollback if it does not start); daily backup at 04:00 (last 14 kept in `/srv/yaprak/backups`); weekly Docker clean-up; OS security updates.

By hand: `yaprak status`, `yaprak logs`, `yaprak update [vX.Y.Z]`, `yaprak rollback`, `yaprak backup`, `yaprak restore FILE`, `yaprak restart`.
