# HM.com — AI-Powered SEO Heading Intent Analyzer & Content Outline Architect

HM.com is a production-ready, full-stack Next.js 15 + TypeScript + PostgreSQL + AI SaaS platform for analyzing competitor SERP headings semantically, clustering identical search intents, identifying exact/near/semantic duplicates, surfacing content gaps, and architecting strictly structured H1–H4 article outlines.

---

## Key Capabilities

1. **Project Input System**: Primary/main keyword context, supporting keywords, searchable country & language dropdowns, and 3 analysis modes (**Strict Search Intent** default, **Balanced Semantic Analysis**, **Comprehensive Topic Coverage**).
2. **Multi-Format Heading Parser**: Parses `H1:`–`H4:`, Markdown (`#`–`####`), HTML `<h1>`–`<h4>`, numbered outlines, indented bullets, plain-text lines, plus `.txt`, `.csv`, `.docx`, and `.json` file imports while preserving original competitor headings verbatim.
3. **AI Semantic Search Intent Analyzer & Grouping**: Provider-independent AI engine (OpenAI, Google Gemini, Anthropic Claude, or any OpenAI-compatible endpoint such as Ollama/Groq/OpenRouter) with strict prompt-injection isolation and Zod schema validation.
4. **Duplicate & Overlap Detector**: Detects exact, near, semantic, and partial-overlap heading pairs while distinguishing wording overlap from true search-intent duplication.
5. **Keep / Remove / Merge / Rewrite Workbench**: Actionable recommendations with full user override controls (**Approve**, **Reject**, **Change Decision**, **Edit Text**, **Restore Original**, **Add to Outline**).
6. **Interactive Final Article Structure Builder**: Drag-and-drop, move up/down, indent/outdent, collapse/expand, live H1–H4 hierarchy validation (preventing skipped levels like H4 under H2), debounced autosave, manual snapshots, and version restoration.
7. **Missing Topics & Overlap Analyzer**: Categorizes gaps as confirmed gaps, AI-inferred opportunities, or topics requiring further SERP research — without fabricating Google search volume or ranking guarantees.
8. **Integrated AI Assistant**: Context-aware Q&A plus 7 one-click research actions (`Explain Decisions`, `Improve Weak Headings`, `Suggest Alternatives`, `Reorganize Outline`, `Compare Headings`, `Find Missing Intent`, `AI Quality Review`).
9. **Export Engine**: Downloadable **TXT**, **DOCX**, **PDF** (outline & full report), **CSV** (headings analysis & duplicate report with spreadsheet formula-injection neutralization), and **JSON**, plus clipboard copy tools.
10. **Security & Data Isolation**: `scrypt` password hashing, HTTP-only database-backed sessions, email verification & password reset tokens, AES-256-GCM encrypted server-side AI credentials, CSRF origin checks, SSRF URL blocking, rate limiting, security headers, and strict per-user PostgreSQL project isolation.

---

## Architecture & Directory Structure

```text
hm-com/
├── drizzle/                    # Generated PostgreSQL SQL migrations
├── public/hm-logo.svg          # HM.com brand vector logo
├── src/
│   ├── app/
│   │   ├── api/v1/             # Versioned REST API (auth, projects, headings, analyze, outline, assistant, export, settings)
│   │   ├── globals.css         # Tailwind v4 + light/dark CSS tokens
│   │   ├── icon.svg            # App favicon
│   │   ├── layout.tsx          # Root metadata & fonts
│   │   └── page.tsx            # Entry point
│   ├── components/             # Modular UI components (auth, layout, dashboard, analyzer, outline, assistant, export, settings)
│   ├── db/                     # Drizzle PostgreSQL schema, dual pg/pglite driver, SQL DDL bootstrap
│   ├── lib/
│   │   ├── ai/                 # Provider-independent AI client, semantic SEO engine, assistant engine
│   │   ├── constants/          # Countries, languages, analysis modes, intent labels
│   │   ├── export/             # TXT, DOCX, PDF, CSV, JSON exporters
│   │   ├── http/               # Auth/CSRF/error response helpers
│   │   ├── security/           # Crypto, session management, rate limiting, Zod & SSRF validation
│   │   ├── seo/                # Heading parser, lexical duplicate detector, hierarchy validator, stats
│   │   └── services/           # Project workspace & export bundle orchestration
│   └── types/                  # Shared domain & workspace DTO TypeScript definitions
└── tests/                      # Unit, DB/AI integration, and live HTTP E2E tests
```

---

## Local Setup Instructions

### Prerequisites
- **Node.js 20+** (tested on Node v24.22.1)
- **npm 10+**
- Optional: External **PostgreSQL 14+** server (if omitted, HM.com automatically initializes a zero-config local PostgreSQL database via `@electric-sql/pglite` stored in `./data/hm-pgdata`).

### Installation

```bash
# 1. Enter project directory
cd hm-com

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env.local
```

Generate secure random secrets for `.env.local` (required in production mode):
```bash
node -e "console.log('APP_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('SESSION_COOKIE_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
```

Configure at least one AI provider either:
- **Server-side** in `.env.local` (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, or `AI_CUSTOM_BASE_URL`), OR
- **Per-account** inside the app via **Settings -> Provider-Independent AI Engine** (encrypted at rest with AES-256-GCM).

### Running Locally

```bash
# Development mode (hot reload)
npm run dev

# Production build & start
npm run build
npm run start
```

Open **http://localhost:3000** in your browser.

---

## Running Tests & Verification

```bash
# TypeScript type check
npm run typecheck

# ESLint
npm run lint

# Unit & PostgreSQL/AI integration tests (Vitest)
npm test

# Live HTTP E2E suite (while server is running on port 3000)
node tests/run-live-http-e2e.mjs
```

---

## Policy & Analytical Limitations

- HM.com only analyzes user-provided headings; it never scrapes protected competitor pages or bypasses CAPTCHAs.
- Confidence scores and missing-topic suggestions are AI analytical guidance, not official Google requirements, search volumes, or ranking guarantees.
- Known limitations:
  - In-memory sliding-window rate limiting (`src/lib/security/rate-limit.ts`) applies per Node process; multi-instance horizontal deployments should swap in Redis-backed rate limiting.
  - Built-in PDF standard Helvetica fonts map non-Latin scripts cleanly to safe ASCII fallback characters; multilingual RTL/Arabic/Urdu PDF rendering can be upgraded by embedding a custom TrueType Noto font file.
