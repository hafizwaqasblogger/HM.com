# HM.com — Production Deployment Guide (No Vercel Required)

HM.com is a full-stack **Next.js 15** + **PostgreSQL** application with server-side API routes (`/api/v1/*`) and AES-256-GCM encrypted credentials. Because GitHub Pages only hosts static HTML/JS files, deploy HM.com to a Node.js/Docker host with PostgreSQL (such as **Render**, **Railway**, **Fly.io**, or **Docker/VPS**).

---

## 1. Option A — Deploy Live via Render.com (Using Your GitHub Account, No Vercel)

`render.yaml` is already included in the repository root and provisions both the Next.js web service and a managed PostgreSQL database automatically.

1. Install Git (if missing) and re-authenticate GitHub CLI on your machine:
   ```powershell
   winget install Git.Git
   & "C:\Program Files\GitHub CLI\gh.exe" auth login -h github.com
   ```
2. Push `hm-com` to your GitHub account:
   ```powershell
   cd C:\Users\ijazt\.gemini\antigravity\scratch\hm-com
   git init
   git add .
   git commit -m "feat: production release of HM.com"
   & "C:\Program Files\GitHub CLI\gh.exe" repo create hm-com --private --source=. --remote=origin --push
   ```
3. Go to **https://dashboard.render.com**, click **Sign in with GitHub**, choose **New -> Blueprint**, and select your `hm-com` repository.
4. Render automatically reads `render.yaml`, creates PostgreSQL (`hm-com-db`), generates `APP_ENCRYPTION_KEY` & `SESSION_COOKIE_SECRET`, builds the app, and gives you your live `https://hm-com.onrender.com` URL.
5. Verify health at `https://<your-render-url>/api/v1/health`.

---

## 2. Option B — Deploy via Docker / Docker Compose (Railway, Fly.io, or Any VPS)

`Dockerfile` and `docker-compose.yml` are ready for containerized PostgreSQL + Next.js standalone deployment:

```bash
export APP_ENCRYPTION_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
export SESSION_COOKIE_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
export POSTGRES_PASSWORD="choose_a_strong_db_password"

docker compose up -d --build
```

---

## 3. Option C — Run Live Locally on Windows (`start-hm.cmd`)

Double-click `start-hm.cmd` (or run `start-hm.cmd` from Command Prompt) inside `C:\Users\ijazt\.gemini\antigravity\scratch\hm-com`:
- Automatically generates random `APP_ENCRYPTION_KEY` and `SESSION_COOKIE_SECRET` into `.env.local` (if absent)
- Uses local persistent PostgreSQL via `@electric-sql/pglite` (`./data/hm-pgdata`)
- Starts HM.com at `http://localhost:3000`

---

## 4. Environment Variables Reference

| Variable | Required | Description |
| :--- | :---: | :--- |
| `DATABASE_URL` | **Yes** | `postgresql://user:password@host:5432/hm_com?sslmode=require` (or `pglite://./data/hm-pgdata` locally) |
| `APP_ENCRYPTION_KEY` | **Yes** | 64-char hex (32-byte) secret for AES-256-GCM API key encryption |
| `SESSION_COOKIE_SECRET` | **Yes** | 64-char hex (32-byte) session secret |
| `NEXT_PUBLIC_APP_URL` | **Yes** | Canonical public HTTPS URL (e.g., `https://hm-com.onrender.com`) |
| `OPENAI_API_KEY` / `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` | Optional | Server-wide default AI fallback (users can also enter encrypted keys inside Settings) |
| `ALLOW_LOCALHOST_AI` | Optional | Keep `false` in production to enforce SSRF protection |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional | Production email delivery for account verification & password recovery |
