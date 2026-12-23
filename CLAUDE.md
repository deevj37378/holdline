# HoldLine

Helps a relative get through to someone being scammed who won't believe it. Full spec: `BUILD_PROMPT.md`.

**Current phase:** 4 (Proof and hardening) built locally; reviews in progress. AI runs on Gemini's free tier. Next: Phase 5 (Polish). Preview deploy waiting on approval.

## Rules that always apply
1. **AI reads and talks. Code decides.** Every status, score, alert and next step comes from deterministic, tested TypeScript.
2. **Never say "safe", never give a scam percentage.** Claim statuses: `contradicted`, `supported`, `cannot_confirm`, `not_checked`. With nothing contradicted: "Nothing contradicts this yet. That doesn't mean it's genuine."
3. **Every claim has an exact quote** from the source; code checks it exists (whitespace/quote-normalised) and drops it otherwise.
4. **Pasted text, screenshots and answers are untrusted.** AI calls reading them get no tools, no secrets; output validated with zod. Injection attempts are shown to the user as a warning sign.
5. **Never fetch a suspicious link.** Only RDAP for the registered domain.
6. **The person at risk keeps control.** No account access, balances, location, monitoring, read tracking, payment blocking/approval.
7. **No fakes.** No mocks, hard-coded AI output, invented stats, fake testimonials or dead buttons. If a service fails, say so and carry on. Sample case labelled "Sample case".
8. Not legal, medical or financial advice. Danger to life → local emergency services first.
9. Never print, commit or log secrets or case content.

Emergency mode contacts: only numbers read on the official page (`source` + `checkedOn` in `src/lib/emergency/packs.ts`).

## Commands
- `npm run dev` — dev server (needs local Postgres: `docker start holdline-pg`, port 54329)
- `npm run ci` — typecheck + lint + unit tests
- `npm run e2e` — Playwright (phone 375px + desktop 1280px), screenshots in `screenshots/`
- `npm run db:generate` / `npm run db:migrate` — Drizzle migrations (committed in `drizzle/`)
- `npm run eval` — code-only evaluation into `evals/results` (shown on `/evidence`); `-- --ai` runs the AI parts (ask first if over $5)

## Layout
- `src/lib/ai/` — every AI call, prompt and schema. `call.ts` is the only way to a provider: Claude if `ANTHROPIC_API_KEY` is set, else Gemini free tier. On the free tier `policy.ts` allows only made-up text (sample case, example story) and blocks the UK/EEA/Switzerland. Never loosen that
- `src/lib/emergency/` — country packs and the plan engine (no AI)
- `src/db/schema.ts` — Drizzle schema; `src/lib/auth.ts` — Better Auth (email+password, guest via anonymous plugin)
- `src/proxy.ts` — per-request nonce CSP; `/s/*` share pages get no-referrer + noindex
- Decisions: `docs/DECISIONS.md`. Agent reviews: `docs/AGENT_LOG.md`.
