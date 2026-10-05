# Deploying YAPRAK AI Studio

```bash
cp .env.example .env      # fill JWT_SECRET, ADMIN_PASSWORD, PUBLIC_URL and API keys
docker compose up -d --build
```

The app is served on port 8080 (`WEB_PORT`). Put an HTTPS reverse proxy (Caddy, Traefik, Cloudflare) in front of it.

- `web` (nginx) serves the built React app and proxies `/api`, `/files`, `/images` to `api`.
- `api` keeps its database, uploads and generated images in the `yaprak-data` volume. Back this volume up.
- Admin login: `ADMIN_EMAIL` / `ADMIN_PASSWORD` at `/admin/login`. Image and chat keys, models and the prompt are editable in Admin > Settings > Models & prompt; keys set there are stored in the data volume.
- Image generation needs a Google Gemini key with billing enabled (free tier has no image quota), or a funded KIE account.
- Local development: see `yaprak-api/README.md` and `yaprak-studio/README.md`.
