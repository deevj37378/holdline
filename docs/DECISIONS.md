# Decisions

Small decisions made while building, so they can be questioned later.

| Date | Decision | Why |
|---|---|---|
| 2026-12-22 | Next.js 16.5 with `cacheComponents` and `partialPrefetching` **off** | Almost every page is per-user, and the nonce CSP needs dynamic rendering anyway. Avoids wrapping everything in Suspense. |
| 2026-12-22 | Root layout reads `headers()` so every page renders dynamically | Required for the per-request CSP nonce to reach Next's scripts. |
| 2026-12-22 | `style-src 'self' 'unsafe-inline'` (scripts remain nonce + `strict-dynamic`) | Next.js internals set inline style attributes (route announcer); a nonce cannot cover style attributes. Style injection is far lower risk than script injection, and all user content is rendered as text. |
| 2026-12-22 | Postgres driver `postgres` (postgres.js) with Drizzle | Works against both local Docker Postgres and Neon's pooled endpoint (`prepare: false`). |
| 2026-12-22 | Guest access = Better Auth `anonymous` plugin; upgrade moves ownership in `transferGuestData` | Spec requires upgrading without losing the case. |
| 2026-12-22 | Better Auth rate limit stored in Postgres (`auth_rate_limit`) | In-memory limits don't hold across serverless instances. |
| 2026-12-22 | Default model `claude-opus-5-5` via `ANTHROPIC_MODEL` | Spec names `claude-opus-5-6`, which I could not confirm exists. Will check with the Models API once a key is available; change the env var to switch. |
| 2026-12-22 | Light theme only | Calm, consistent look across both users' screens; dark mode is not in the spec. Revisit in Phase 5 if time allows. |
| 2026-12-22 | UK pack uses "Report Fraud" (0300 123 2040), not Action Fraud | GOV.UK says Report Fraud replaced Action Fraud on 4 Dec 2025, same number. Scotland reports to Police Scotland on 101 (Stop! Think Fraud). |
| 2026-12-22 | US pack has no bank-side number | There is no US equivalent of UK 159; the step tells people to use the number on the back of the card. |
| 2026-12-22 | AU/SG/IN packs from pages read today. India's emergency number left out | 112.gov.in and mha.gov.in didn't render or returned 403, so it couldn't be confirmed. The banner already says "call your local emergency number". Scamwatch, cyber.gov.au and IDCARE returned 403, so their numbers come from the AFP and Australian Banking Association pages that list them. |
| 2026-12-22 | People-check "yes" stays `supported` (spec mapping) | Reviewer suggested `cannot_confirm`, since a scammer holding the link could press yes. Kept the spec. Instead, the share box says to send it to a number you already had, and every link check says what it can't prove. |
| 2026-12-22 | Retention job is a Vercel Schedules private function target (`api/jobs/purge`) | Recommended over a public path + `CRON_SECRET`. **Check the build-output function path with `vercel build` before the first deploy**, because Next.js route output paths can differ. The job only applies the published 90-day rule, so an unexpected trigger can't do harm. |
| 2026-12-22 | Sample case is a fresh, private copy per visitor | Nobody can change what another judge sees. The content is hand-written, and every status is computed by code when the copy is made. |
| 2026-12-23 | AI runs on Gemini's free tier (`gemini-3.5-flash-lite`, then `gemini-3.1-flash-lite`); Claude is used instead whenever its key is set | No budget for a paid API. Vercel AI Gateway's free credit needs a card. |
| 2026-12-23 | On the free tier the AI only gets made-up text, and is off in the UK, EEA and Switzerland | Google's terms: no personal or sensitive information on unpaid services, human review possible, and paid tier only for users in those countries. Enforced in `src/lib/ai/policy.ts`, not just in notices. |
