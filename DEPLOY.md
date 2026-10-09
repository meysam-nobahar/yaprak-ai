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
- Admin login: `ADMIN_EMAIL` / `ADMIN_PASSWORD` at `/admin/login`. Image and chat keys, models and the prompt are editable in Admin > Settings > Models & prompt; keys set there are stored in the data volume.
- Image generation uses OpenRouter by default (add credits at openrouter.ai and paste the key in Admin > Settings > Models & prompt). Google Gemini (billing enabled) and KIE are selectable there too; each service keeps its own key and model.
- Local development: see `yaprak-api/README.md` and `yaprak-studio/README.md`.

## Bale bot (Admin > Settings > Bots)
1. In Bale, ask `BotFather` to create a bot; copy its token.
2. Paste the token in the Bots tab and save (it is stored encrypted in the data volume; it is encrypted with `MESSAGING_SECRET_KEY`, or `JWT_SECRET` when that is not set, so changing either one means entering the token again).
3. Press "Connect": the server checks the token, reads the bot's username and registers the webhook `https://<your domain>/api/bot/bale/<secret>`. Bale only calls HTTPS addresses (ports 443 or 88), and sends no secret header, so the secret is part of the address. Set `PUBLIC_BASE_URL` if the app sits behind a proxy that hides its public address.
4. Outside production nothing is really sent (`MESSAGING_DRY_RUN` defaults to true there); set `MESSAGING_DRY_RUN=false` to try it for real in development.
