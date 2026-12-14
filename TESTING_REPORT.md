# HM.com — Final Quality Assurance & Testing Report

This report records the verification results across all 20 required QA tests and the Section 23 VAT Calculator validation dataset. All automated tests run against real PostgreSQL (`@electric-sql/pglite` with Drizzle ORM migrations), real HTTP route handlers, real file/export generators, and a controlled local HTTP OpenAI-compatible AI server (no hardcoded AI results).

---

## Summary Table

| # | Feature | Test Status | Bugs Found | Fix Applied | Retest Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Project Creation** | **PASSED** (DB Integration + Live HTTP E2E) | None after Drizzle migration fix | Removed `CREATE EXTENSION pgcrypto` from `src/db/migrations.ts` because PostgreSQL 17/PGlite provides `gen_random_uuid()` natively | **PASSED** (`POST /api/v1/projects` -> `201`) |
| **2** | **Primary Keyword** | **PASSED** (DB Integration + Live HTTP E2E) | None | Stored and anchored across analysis & validation | **PASSED** |
| **3** | **Supporting Keywords** | **PASSED** (DB Integration + Live HTTP E2E) | None | Persisted as PostgreSQL `JSONB` array & passed as supporting context | **PASSED** |
| **4** | **Competitor Input** | **PASSED** (DB Integration + Live HTTP E2E) | Typo in `headings/route.ts` returning `intraInputDuplicates` identifier | Fixed property shorthand to `intraInputDuplicates: intraDuplicates` | **PASSED** (`PUT /api/v1/projects/[id]/headings` -> `200`, 12 headings saved) |
| **5** | **Heading Parser** | **PASSED** (Unit Tests + Live HTTP Import E2E) | Test count expectation miscounted duplicate line (7 valid vs 6) | Verified `H1`–`H4`, Markdown `#..####`, HTML `<h1>..<h4>`, numbered `1.1.1`, plain-text `UNKNOWN`, malformed line detection, `.txt`, `.csv`, and `.docx` HTML extraction | **PASSED** (`tests/unit-engines.test.ts`) |
| **6** | **Semantic Intent Analysis** | **PASSED** (DB/AI Integration + Live HTTP E2E) | None | Verified structured Zod-validated intent categorization and semantic clustering | **PASSED** |
| **7** | **Different Intent Detection** | **PASSED** (DB/AI Integration + Live HTTP E2E) | None | Verified `Adding VAT / Inclusive` vs `Removing VAT / Exclusive VAT` and online vs USSD checks stay separate | **PASSED** |
| **8** | **Duplicate Detection** | **PASSED** (Unit + DB/AI Integration + Live HTTP E2E) | Lexical `partial_overlap` threshold (0.48 Jaccard) missed 2-of-5 content-word overlaps (`How to Check UIF Balance?` vs `How to Check UIF Payment History?`, Jaccard 0.40) | Calibrated `detectLexicalDuplicates()` in `src/lib/seo/lexical-duplicates.ts` to trigger `partial_overlap` when `sharedCount >= 2 && jaccard >= 0.35` | **PASSED** (Exact, Near, Semantic, Partial Overlap all verified) |
| **9** | **Parent & Child Detection** | **PASSED** (Unit + DB/AI Integration + Live HTTP E2E) | None | Verified `H2` -> `H3` -> `H4` (`Bulk Calculation and File Upload` nested under Excel `H3`) | **PASSED** |
| **10** | **Keep / Remove / Merge / Rewrite** | **PASSED** (DB/AI Integration + Live HTTP E2E) | Missing optional `userOverrideAction?` property type in `DecisionRowInput` (`stats.ts`) | Made `userOverrideAction` optional in `DecisionRowInput` (`src/lib/seo/stats.ts`) | **PASSED** (`PATCH /api/v1/projects/[id]/decisions/[decisionId]` -> `200`, original heading preserved) |
| **11** | **Missing Topic Detection** | **PASSED** (DB/AI Integration + Live HTTP E2E) | None | Verified `evidenceBasis` distinction (`confirmed_gap_in_supplied_material`, `ai_inferred_opportunity`, `requires_further_serp_research`) | **PASSED** |
| **12** | **Outline Generator** | **PASSED** (Unit + DB/AI Integration + Live HTTP E2E) | None | Verified Section 23 hierarchy (1 H1, 4 H2, 7 H3, 1 H4) without skipped levels | **PASSED** |
| **13** | **Manual Editing** | **PASSED** (Unit + Live HTTP E2E) | None | Verified `validateOutlineHierarchy()` catches `SKIPPED_LEVEL_H2_TO_H4`, `MULTIPLE_H1`, `ORPHAN_H3`, plus `stepHeadingLevel()` & `PUT /outline` | **PASSED** |
| **14** | **Saving & Version Restore** | **PASSED** (Live HTTP E2E) | None | Verified `manual` snapshot save, pre-restore checkpoint creation, and `POST /outline/restore` (`ai_initial`) | **PASSED** |
| **15** | **Export (All 7 Formats)** | **PASSED** (Unit + Live HTTP E2E) | E2E harness read `.buf` on `application/json` response; CSV unit test omitted RFC-4180 quotes on header check | Updated `tests/run-live-http-e2e.mjs` for JSON response handling and verified all 7 exports (`txt`, `docx`, `pdf`, `analysis_pdf`, `headings_csv`, `duplicates_csv`, `json`) plus CSV formula neutralization | **PASSED** |
| **16** | **Authentication** | **PASSED** (DB Integration + Live HTTP E2E) | None | Verified registration, `scrypt` password hashing, email verification token consumption, logout, forgot/reset password, and session invalidation | **PASSED** |
| **17** | **Security** | **PASSED** (Unit + Live HTTP E2E) | Production mode SSRF guard blocked localhost custom AI URL in first E2E run against `next start` without `ALLOW_LOCALHOST_AI` (expected security behavior) | Documented `ALLOW_LOCALHOST_AI=true` in `.env.example` for optional local AI servers; verified CSRF cross-origin `403`, SSRF metadata IP blocking, AES-256-GCM key encryption, prompt tag stripping, rate limiting | **PASSED** |
| **18** | **Responsive Design** | **PARTIAL / NEEDS LIVE BROWSER CHECK** | Browser subagent failed with `429 RESOURCE_EXHAUSTED` quota limit on `flash` model | Responsive Tailwind layout, mobile hamburger drawer, `overflow-x: hidden`, and JSX lint/build compiled cleanly; live browser visual inspection could not execute due to quota exhaustion | **PENDING LIVE BROWSER VERIFICATION** |
| **19** | **AI Failure Handling** | **PASSED** (DB/AI Integration + Live HTTP E2E) | None | Verified `428 AI_NOT_CONFIGURED` when unconfigured (no fake results), plus `AiInvalidResponseError`, `AiRateLimitError` (429), `AiProviderError` (500), and `AiTimeoutError` | **PASSED** |
| **20** | **Data Isolation** | **PASSED** (DB Integration + Live HTTP E2E) | None | Verified User B receives `null` at service layer and `404` on `GET /api/v1/projects/[id]` and `/export` for User A's project | **PASSED** |
| **23** | **Demo Validation (VAT Calculator UAE)** | **PASSED** (DB/AI Integration + Live HTTP E2E) | None | Verified all 12 headings preserved, Adding vs Removing VAT separated, Bulk Calculation placed at H4 under Excel H3, UAE sectors & threshold structured cleanly | **PASSED** |

---

## Verification Commands Executed

- `npx tsc --noEmit` — **Passed** (0 TypeScript errors)
- `npm run lint` — **Passed** (0 ESLint errors or warnings)
- `npm test` (`vitest run`) — **Passed** (`tests/unit-engines.test.ts` 6/6, `tests/db-ai-integration.test.ts` 4/4 — 10/10 tests)
- `npm run build` (`next build --turbopack`) — **Passed** (23 routes compiled cleanly)
- `node tests/run-live-http-e2e.mjs` (against live Next.js server + PGlite PostgreSQL) — **Passed** (Health, Auth lifecycle, CSRF 403, AI 428 unconfigured check, AI key encryption & test connection, VAT Calculator UAE analysis, Decision override, Outline edit & restore, Assistant query, all 7 Exports, Cross-User IDOR 404, Account deletion)
