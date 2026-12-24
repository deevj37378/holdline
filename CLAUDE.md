# HoldLine

Before you click, pay or reply, check with HoldLine. For an older person and the one to three people they trust: Check, Ask, Protect, Recover. Spec: `FINAL_PROMPT.md` (replaces `PRODUCT_PROMPT.md` and `BUILD_PROMPT.md` where they disagree). Progress: `docs/PROGRESS.md`. Finish by 26 Dec 2026 12:00 IST.

Live: https://holdline-pi.vercel.app (GitHub deevj37378/holdline, public; a push to `main` deploys production). Before every push: `npm run ci`, `npm run build`, `npm run e2e`.

## Rules that always apply
1. **AI reads. Code decides.** The AI reports facts (sender, situation, actions with a direction) and pressure signs, with exact quotes. Tested TypeScript (`src/lib/check/patterns.ts`, `decide.ts`) chooses every result, alert and next step. "Stop" from an AI-reported request needs both: code finds the exact quote in the message, **and** either the sender/situation matches the pattern or code finds the request's own words in that quote, in each supported language.
2. **Never say "safe" and never show a scam percentage.** Exactly three results: `stop`, `check_first`, `nothing_found` ("We found no warning signs. That doesn't mean it's genuine."). One approved exception (Deev, 24 Dec): when part of a check didn't run and code found nothing, the answer is `incomplete` ("We couldn't finish this check."): neutral, no reasons, says what was and wasn't checked, offers "Try again" and "Ask someone I trust". Never "safe", never "no warning signs", never a warning without a reason.
3. **Every signal shown needs an exact quote** that code finds in the original text. Otherwise drop it.
4. **Everything submitted is untrusted.** AI calls get no tools and no secrets; output validated with zod. Text that tries to instruct the AI is itself a warning sign.
5. **Never open a suspicious link.** RDAP for the domain and hashed Safe Browsing lookups only.
6. **The older person owns their account and circle.** Nobody sees their checks unless they share one or turn on an alert. No hidden monitoring, location, balances, bank logins or read tracking. They can remove anyone at any time.
7. **Real messages go only to an AI provider that doesn't keep or train on them** (`src/lib/ai/policy.ts`). Never Gemini's free tier; Groq only with `GROQ_ZDR_CONFIRMED=true`.
8. No invented statistics, testimonials or dead buttons. If a service fails, say what wasn't checked and carry on.
9. Not legal, medical or financial advice. Danger to life comes first, with local emergency services.
10. Never print, commit or log secrets, message content or names. Text a person pastes is never put in a web address, a log, an alert or an error report.

No scripted stories, sample cases, fictional banks or simulated conversations in the product. Test data lives only in `tests/` and `evals/`. Never write "elderly", "victim" or "vulnerable" in the interface.

Emergency contacts and protection steps: only what was read on the official page (`source` + `checkedOn`).

## Commands
- `npm run dev` — dev server (needs local Postgres: `docker start holdline-pg`, port 54329)
- `npm run ci` — typecheck + lint + unit and integration tests
- `npm run e2e` — Playwright (phone 375px + desktop 1280px), screenshots in `screenshots/`
- `npm run db:generate` / `npm run db:migrate` — Drizzle migrations (committed in `drizzle/`)
- `npm run eval` — code-only evaluation into `evals/results` (shown on `/evidence`); `-- --ai --use-live-allowance` runs the AI parts (spends the live site's free daily AI allowance)

## Layout
- `src/lib/ai/` — every AI call, prompt and schema. `call.ts` is the only way to a provider; order Claude → Cloudflare Workers AI → Groq. `availability.ts` picks usable providers (policy, spend cap, shared neuron allowance with ~20% kept for signed-in people). Never loosen `policy.ts`.
- `src/lib/check/` — the checker: `run.ts` runs everything, `decide.ts` is the only place a result is chosen, `rules.ts` sourced rules and signals, `links.ts`, `safebrowsing.ts`, `call.ts` ("Someone called me"), `present.ts` (plain words)
- `src/lib/checks/` — domain look-alikes, official domains, RDAP (also used by cases); `src/lib/text/injection.ts` — instructions aimed at an AI
- `src/lib/emergency/` — country packs and the plan engine (no AI)
- `src/lib/talk/` — sourced conversation guidance and the call card (no AI)
- `src/lib/protect/` — Pwned Passwords range check (browser only)
- `src/db/schema.ts` — Drizzle schema; `src/lib/auth.ts` — Better Auth
- `src/proxy.ts` — per-request nonce CSP; `/s/*` share pages get no-referrer + noindex
- Navigation: `src/components/BottomNav.tsx` (Check, My people, Protect, Help now)
- Decisions: `docs/DECISIONS.md`. Agent reviews: `docs/AGENT_LOG.md`.
