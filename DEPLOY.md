# Deploying YAPRAK AI Studio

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
