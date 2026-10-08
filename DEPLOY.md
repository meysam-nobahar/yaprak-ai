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
