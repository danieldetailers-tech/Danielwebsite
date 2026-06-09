# AGENTS.md

## Cursor Cloud specific instructions

### Product

Static marketing + booking site for **Detailing by Daniel** (`index.html`, `app.js`, `styles.css`) with an **admin dashboard** (`admin.html`, `admin.js`). The primary backend is a **Cloudflare Worker** (`src/worker.js`) with two local/remote **D1** databases (`daniels_detailers`, `daniels_scheduling`).

There is no ESLint config, no real test suite (`npm test` is a stub), and no frontend build step (`npm run build` is a stub).

### Local development services

Run **two processes** for full local development:

| Service | Command | URL |
|---|---|---|
| Worker API | `npx wrangler dev --port 8787 --local` | `http://localhost:8787` |
| Static site | `npx --yes serve . -l 3000` | `http://localhost:3000` |

`serve` redirects `/index.html` → `/index`; use `http://localhost:3000/` or `http://localhost:3000/index`.

### First-time / fresh VM setup (beyond `npm install`)

1. Create `.dev.vars` in the repo root (not committed) with:
   - `ADMIN_PASSWORD` — password for `admin.html` login against local Worker
   - `ADMIN_SESSION_SECRET` — random string for signing admin session tokens
2. Apply local D1 migrations (idempotent):
   - `npx wrangler d1 migrations apply daniels_detailers --local`
   - `npx wrangler d1 migrations apply daniels_scheduling --local`

### API base URL caveat

`app.js` and `admin.js` hardcode `API_BASE` to the **production** Worker URL (`https://daniels-detailers-api.danieldetailers.workers.dev`). The static site UI therefore talks to production by default in the browser. To exercise the **local** Worker from the browser, temporarily set `API_BASE` to `http://localhost:8787` in both files (or use `curl` against `:8787`).

### Verify local API with curl

```bash
curl http://localhost:8787/api/reviews
curl -X POST http://localhost:8787/api/admin/login \
  -H 'Content-Type: application/json' \
  -d '{"password":"YOUR_ADMIN_PASSWORD"}'
```

### Optional paths (not required for primary dev)

- `server.js` — legacy Express + SQLite all-in-one server; dependencies (`express`, `better-sqlite3`) are **not** in `package.json` and it lacks admin endpoints.
- `functions/api/*` — Cloudflare Pages Functions alternate; partial API only.
- `tools/remove_pricing_bg.py` — one-off Pillow asset utility.

### Production deploy

See `notes/CODER_INSTRUCTIONS.md` and `README.deploy.md`. Worker deploy: `npx wrangler deploy`. Static files deploy separately (GoDaddy FTP / GitHub Actions).
