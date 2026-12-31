# Deploying LuminaBoard to Production

LuminaBoard runs as a single **Node 24 + Express + WebSocket (`/ws`) + SQLite (`node:sqlite`)** server (`npm run build && npm start`). Because WebSockets and SQLite are stateful, deploy to a persistent container platform with a disk volume mounted at `/data`.

---

## 1. Required Production Environment Variables

| Variable | Recommended Value | Purpose |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Enables strict CORS/cookie/HSTS behavior |
| `PORT` | `3001` | HTTP & WebSocket port |
| `DATA_DIR` | `/data` | Persistent volume path for `luminaboard.sqlite` |
| `TRUST_PROXY` | `true` | Needed behind Fly/Render/Railway TLS proxies |
| `SESSION_SECRET` | `openssl rand -hex 32` | Signs HttpOnly login cookies across restarts |
| `REQUIRE_AUTH` | `true` | Scopes boards, courses & Study Labs per signed-in account |
| `ALLOWED_ORIGINS` | `https://yourdomain.com` | Comma-separated browser origins allowed for CORS & WS |
| `GEMINI_API_KEY` | `AIza...` | Server key for `gemini-3.8-flash` (vision, grader, exams) |
| `ANTHROPIC_API_KEY` | `sk-ant-...` | Optional fallback key for `claude-haiku-5-5` |
| `AI_DAILY_QUOTA_PER_IP` | `250` | Daily cap per user/IP on server-paid AI calls |

> **Important:** Microphone WebRTC voice and browser speech recognition require **HTTPS** (`window.isSecureContext === true`). All platforms below terminate HTTPS automatically.

---

## 2. Option A — Fly.io (Recommended)

```bash
fly launch --no-deploy
fly volumes create luminaboard_data --size 5 --region iad
fly secrets set \
  SESSION_SECRET="$(openssl rand -hex 32)" \
  GEMINI_API_KEY="YOUR_KEY" \
  ALLOWED_ORIGINS="https://your-app.fly.dev"
fly deploy
```

`fly.toml` already mounts `luminaboard_data` to `/data`, enforces HTTPS, and polls `/api/health`.

---

## 3. Option B — Render

1. Push the repo to GitHub/GitLab.
2. Create a **Blueprint** in Render using `render.yaml`.
3. Fill in `GEMINI_API_KEY` and `ALLOWED_ORIGINS` (`https://your-service.onrender.com`) when prompted.
4. Render automatically provisions the `/data` disk, `SESSION_SECRET`, and `/api/health` check.

---

## 4. Option C — Railway

1. Create a new project -> **Deploy from GitHub repo** (uses `Dockerfile` automatically).
2. Add a **Volume** mounted at `/data`.
3. Set `NODE_ENV=production`, `DATA_DIR=/data`, `TRUST_PROXY=true`, `REQUIRE_AUTH=true`, `SESSION_SECRET`, `GEMINI_API_KEY`, and `ALLOWED_ORIGINS`.

---

## 5. Option D — Docker Compose (VPS / Self-Hosted)

1. Fill in `.env` (`SESSION_SECRET`, `GEMINI_API_KEY`, `REQUIRE_AUTH=true`, `ALLOWED_ORIGINS=https://board.yourschool.org`).
2. Run:
   ```bash
   docker compose up -d --build
   ```
3. Put Caddy or Nginx in front of port `3001` for TLS + WebSocket upgrades (`/ws`).

---

## 6. Option E — Vercel (site) + Render (API & live sync)

Vercel serves the static app from its CDN and gives every pull request a preview link; Render runs the stateful server (WebSockets, in-memory rooms, SQLite on a disk). Vercel can't host the server itself: classroom sync needs every participant on one long-lived process, and its disk is not persistent.

How the pieces talk:

- Browser → Vercel `/api/*` → Render (`vercel.json` proxies these, so login cookies stay first-party and Vercel adds the `x-lumina-proxy-secret` header).
- Browser → `wss://<render-host>/ws` directly for live sync (`BACKEND_URL` is baked into the build).

**Render** (New → Blueprint → this repo, uses `render.yaml`):

| Variable | Value |
| :--- | :--- |
| `ALLOWED_ORIGINS` | `https://<your-vercel-domain>,https://<project>-*-<team>.vercel.app` (list every production domain Vercel shows; the wildcard entry covers previews) (the second entry covers preview deployments; `*` never matches a dot) |
| `PROXY_SHARED_SECRET` | Same random value as on Vercel (`openssl rand -hex 32`) |
| `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` | Your AI keys |

**Vercel** (import the repo; `vercel.json` sets the build):

| Variable | Value |
| :--- | :--- |
| `BACKEND_URL` | `https://<your-service>.onrender.com` (no trailing slash) |
| `PROXY_SHARED_SECRET` | Same value as on Render (mark as Sensitive) |

Without the shared secret the API still works, but every visitor appears to come from Vercel's proxy, so rate limits and the daily AI quota are shared by everyone.

---

## 7. Durable Storage Without a Disk — Supabase (Optional)

Hosts without a persistent disk (for example Render's free plan) start every deploy, restart and wake-up with an empty filesystem. Set `DATABASE_URL` to a Postgres database and LuminaBoard keeps its data there:

- The server still works on a fast local SQLite copy. SQLite triggers record every changed row, and a background loop uploads changes every ~2 s (gzip-compressed) plus once more on shutdown.
- On boot, an empty local copy is restored from Postgres before the server starts listening (startup waits at most ~20 s for the database).
- Data lives in the `lumina.sync_rows` table, outside Supabase's public API schema, with row-level security enabled.

Supabase setup: create a project → **Connect** → copy the **Session pooler** URI (works over IPv4) → replace `[YOUR-PASSWORD]` (reset it under Project Settings → Database if needed) → set it as `DATABASE_URL` on the server. `GET /api/health` reports `cloudStorage.connected`, pending changes and rows restored at boot.

**Waking up.** Render's free plan stops the server about 15 minutes after the last visit, and starts it again for the next one: that visitor can wait up to a minute, and the page says so. Open the site a few minutes before a lesson, or choose a plan that does not sleep. To keep our own part of the wait short, the image runs one bundled file (`scripts/build-server.mjs`, `server-dist/index.mjs`) that Node has already compiled: measured here 0.4 s and 143 MB, against 2.7 s and 310 MB from the sources. `npm start` still runs the sources.

Free-plan notes: Supabase pauses projects after about a week without activity (restore it from the dashboard; the app keeps queueing changes meanwhile), and very large boards (many imported PDF pages) count toward the 500 MB database limit.

---

## 8. WebRTC Voice Across School / Campus Firewalls (Optional)

Home/office Wi-Fi works with default Google STUN servers. If teachers and students connect behind strict school NATs, configure a TURN relay (Metered, Cloudflare Calls TURN, or Coturn):

```env
WEBRTC_TURN_URLS=turn:global.relay.metered.ca:80,turns:global.relay.metered.ca:443
WEBRTC_TURN_USERNAME=your_username
WEBRTC_TURN_CREDENTIAL=your_credential
```

You can verify live key status, daily AI quotas, TLS mic readiness, TURN status, and SQLite stats anytime in the app under **Sign In / Account -> System & Ship Status** (or `⌘K -> System & Ship Readiness Status`).

## Automatic checks

Every pull request runs `.github/workflows/checks.yml`: types, translations, unit tests, and the browser
checks in `e2e/` on the built app, including a whole lesson with 28 people on production-like settings.
No AI key is used. To run them yourself: `npm run build`, then `npm run e2e` (or `npm run e2e -- quiz`).

`npm run stress:lumina` asks a running server's real AI a few hundred spoken requests and reports what
Lumina got wrong. It uses the AI budget, so it is not part of the automatic checks.
