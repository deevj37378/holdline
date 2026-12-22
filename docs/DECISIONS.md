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
