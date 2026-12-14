# HM.com — 100% Free Production Deployment Guide (No Vercel & No Credit Card)

HM.com is a full-stack **Next.js 15** + **PostgreSQL** application with server-side API routes (`/api/v1/*`) and AES-256-GCM encrypted credentials.

---

## Option 1 — 100% Free & No Credit Card: Netlify + Neon PostgreSQL (Recommended)

Both **Neon** and **Netlify** offer free tiers using **Sign in with GitHub** with **zero credit card required**.

### Step A: Create Free PostgreSQL Database on Neon (1 Minute)
1. Go to **https://console.neon.tech** and click **Continue with GitHub**.
2. Create a new project named `hm-com`.
3. Copy the **Connection String** (starts with `postgresql://...`).

### Step B: Deploy HM.com Live on Netlify (2 Minutes)
1. Go to **https://app.netlify.com** and click **Sign up with GitHub**.
2. Click **Add new site -> Import an existing project -> GitHub** and select **`hafizwaqasblogger/HM.com`**.
3. Netlify automatically detects [netlify.toml](netlify.toml) (`npm run build`).
4. Click **Add environment variables** before deploying:
   - `DATABASE_URL` = *(paste your Neon PostgreSQL connection string)*
   - `APP_ENCRYPTION_KEY` = *(any 64-character hex secret — generate locally via `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) *
   - `SESSION_COOKIE_SECRET` = *(another 64-character hex secret)*
   - `AI_DEFAULT_PROVIDER` = `openai` (or `gemini` / `anthropic`)
   - `AI_DEFAULT_MODEL` = `gpt-4o-mini`
5. Click **Deploy site** — Netlify builds HM.com and gives you your live `https://...netlify.app` URL!

---

## Option 2 — Manual Free Web Service on Render.com (Avoid Paid Blueprints)

Render Blueprints that provision a managed Render database often prompt for billing/payment verification. Instead:
1. Create a free PostgreSQL database on **https://console.neon.tech** (no card).
2. In Render Dashboard, click **New + -> Web Service** (not Blueprint), connect `hafizwaqasblogger/HM.com`, pick **Free ($0/month)**, set Build Command `npm install && npm run build`, Start Command `npm run start`, and paste `DATABASE_URL`, `APP_ENCRYPTION_KEY`, `SESSION_COOKIE_SECRET`.

---

## Option 3 — Docker / Docker Compose (VPS, Railway, Fly.io)

`Dockerfile` and `docker-compose.yml` are ready for containerized PostgreSQL + Next.js standalone deployment:

```bash
export APP_ENCRYPTION_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
export SESSION_COOKIE_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
export POSTGRES_PASSWORD="choose_a_strong_db_password"

docker compose up -d --build
```

---

## Option 4 — Run Locally on Windows (`start-hm.cmd`)

Double-click `start-hm.cmd` inside `C:\Users\ijazt\.gemini\antigravity\scratch\hm-com`:
- Auto-generates random `APP_ENCRYPTION_KEY` and `SESSION_COOKIE_SECRET` into `.env.local` (if absent)
- Uses local persistent PostgreSQL via `@electric-sql/pglite` (`./data/hm-pgdata`)
- Launches HM.com at `http://localhost:3000`
