# HoldLine

**Before you click, pay or reply, check with HoldLine.**

![HoldLine: paste a message or link to check it](docs/screenshot.png)

Live: https://holdline-pi.vercel.app · How well it works: https://holdline-pi.vercel.app/evidence

HoldLine is for an older person and the one to three people they trust. It does four things:

- **Check.** Paste a message or link, add a screenshot, or answer five questions about a phone call or a payment. You get one of three answers: **Stop**, **Check first**, or **We found no warning signs** ("That doesn't mean it's genuine"). If part of the check couldn't run and code found nothing, it says **We couldn't finish this check** instead, with what was and wasn't checked and a way to try again: never "no warning signs", and never a warning without a reason. Every reason quotes the exact words it's about. There's no sign-up, and nothing you check is saved. Signed-in people can also forward an email to a private HoldLine address.
- **Ask.** One tap sends a check to someone you trust: "Looks fine to me", "Don't do it" or "I'll call you". If the first person doesn't answer within 10 minutes, the next is asked. "Is it really you?" asks a relative whether the person messaging you is really them.
- **Protect.** A short, personal list of jobs (two-step sign-in, removing remote-control apps, checking whether a password has leaked), one at a time, kept on the phone.
- **Recover.** "Something has already happened": the urgent steps in order, the bank's fraud line for your country, what to say on the call, and a record for the bank and the police. It works offline.

A relative helping someone who won't believe it's a scam can open a private **case**. It holds what they've been told, checks what can be checked, asks the people named in the story, and prints a call card for one calm conversation.

The person being protected owns their account and their circle. Nobody sees their checks unless they send one. There's no location tracking, no bank connection, no read receipts, and they can remove anyone at any time.

## How it works

```mermaid
flowchart LR
  A[Message, link, screenshot,<br/>call or payment answers] --> B[Code: rules, link tricks,<br/>look-alike domains, injection]
  A --> C[AI reads facts only:<br/>sender, situation, requests,<br/>pressure, with exact quotes]
  A --> D[Link checks: RDAP age,<br/>hashed Safe Browsing lookup]
  C --> E{Code checks every quote<br/>is really in the message}
  B --> F[decide.ts: the only place<br/>a result is chosen]
  E --> F
  D --> F
  F --> G[Stop / Check first /<br/>No warning signs]
  G --> H[Plain words + next step]
  G -. if they choose .-> I[Ask a trusted person<br/>push alert, 10-minute hand-on]
```

### How AI and code share the work

**The AI reads. Code decides.** The AI gets the text with no tools and no secrets. It returns facts as JSON, validated with zod: who the sender claims to be, the situation, what it asks for, and pressure signs, each with an exact quote. Code (`src/lib/check/patterns.ts`, `decide.ts`) then:

- drops any quote it can't find in the original text;
- says **Stop** from an AI-reported request only when the quote is found **and** either the sender or situation fits a known pattern, or the request's own words are in the quote (in English, Spanish and Hindi);
- chooses every result, reason, alert and next step.

Text that tries to instruct the AI is itself a warning sign. If the AI is off, busy or slower than 10 seconds, the code-only answer is shown, with a note saying what wasn't checked.

Payments, phone calls, Help now, Protect and the call card use no AI at all.

## Privacy

- Pasted text and screenshots go only to an AI provider that doesn't keep or train on them (`src/lib/ai/policy.ts`: never Gemini's free tier; Groq only with zero data retention confirmed). The live site uses Cloudflare Workers AI.
- Pasted text is never put in a web address, a log, an alert or an error report. Suspicious links are never opened: we only look up the domain's registration date (RDAP) and do a hashed Safe Browsing lookup.
- Anything kept for signed-in people (names, shared checks, cases) is sealed with AES-256-GCM in the database. Lock-screen alerts never show what a message said.
- People can download everything and delete their account; deleting removes every row.
- Details: `/privacy` and `docs/THREAT_MODEL.md`.

## Languages

English, Spanish and Hindi on Check, results, My people, Before you pay and Help now. **The Spanish and Hindi are machine translated and not yet reviewed by a person**; the language menu says the same. Other pages are English only and say so in the chosen language. Quotes from a message and official names stay in the original.

## Run it

Needs Node 22+ and Docker.

```bash
npm install
docker run -d --name holdline-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=holdline -p 54329:5432 postgres:17-alpine
cp .env.example .env.local      # then fill in BETTER_AUTH_SECRET and HOLDLINE_DATA_KEY
npm run db:migrate
npm run dev                      # http://localhost:3000
```

The checker works without any keys (code only). Add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` for the AI, a Safe Browsing key for link lookups, and VAPID keys for push alerts.

| Command | What it does |
| --- | --- |
| `npm run ci` | typecheck, lint, unit and integration tests |
| `npm run e2e` | Playwright at 375px and 1280px, screenshots in `screenshots/` |
| `npm run eval` | code-only evaluation into `evals/results` (`-- --ai --use-live-allowance` adds the AI and uses the live site's free daily AI allowance, so until 3 January 2027 it only runs `--heldout-only`, once, before 27 December) |

## Test results (24 December 2026)

- `npm run ci`: 298 tests passed (31 files).
- `npm run e2e`: 86 passed, 8 skipped. The skipped tests are phone-only or desktop-only. Coverage includes axe accessibility on every main page, 200% text, keyboard-only use, no JavaScript, offline, and permissions.
- **Evaluation**, the least flattering numbers first (the full list is on `/evidence`):
  - Without the AI, code couldn't decide on **9 of 14** scams in the review set: they get "We couldn't finish this check", not a warning. Most genuine messages (34 of 40) get that too without the AI.
  - Code alone gives Stop to 17 of 44 scams. With the AI (measured on 24 December, before "couldn't finish" existed), 0 of 44 scams were missed, but only **20 of 44** got Stop, and **11 of 40** genuine messages got "Check first".
  - The AI missed the live 10-second limit on **13 of 44** messages.
  - 0 of 40 genuine messages got Stop. 0 of 17 disguise attacks changed the result.
  - All sets were made up for testing and used to adjust the checker. The held-out set hasn't been supplied, so it hasn't been run.

## Limits

- No check can prove a message is genuine. The numbers above come from test messages, not real losses prevented.
- The only AI connected is Cloudflare Workers AI, on its free daily allowance. It's often slow (about 3 in 10 checks fall back to code only), and when the allowance runs out the site is code-only until 00:00 UTC. That happened on 24 December, when two evaluation runs used it up.
- Emergency contacts cover the UK, US, Australia, India and Singapore, each taken from an official page with the date it was checked. India's emergency number isn't listed, because no official page confirming it was found.
- Push alerts and Android sharing haven't been tested on real phones yet.
- Email forwarding sends no email back: the result appears on `/email` and as an alert. Resend keeps received email for 30 days and can't be asked to delete it sooner.
- Not legal, medical or financial advice.

## Credit

HoldLine joins up ideas that earlier projects each did one part of. It doesn't claim to have invented any of them:

- **Second Look** (ForgeHacks, Oct 2026): forward a message, get a verdict, alert family.
- **CrossCheck** (ForgeHacks, Oct 2026): check the claims in a message against registries and domain records.
- **Scam Interrupt** (HackPrinceton, Nov 2026): questions before a payment, with family involved.
- **Wcall**: confirm a relative is real by contacting them on their saved number.

Official sources used for each rule and contact are listed with their links in the app and in `src/lib/check/rules.ts` and `src/lib/emergency/packs.ts`.

## License

[MIT](LICENSE)
