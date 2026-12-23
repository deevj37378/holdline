# Turn HoldLine into a real product

HoldLine already exists in this folder. Turn it into a product an older person can use today, with their own messages, payments, accounts and family. This file replaces `BUILD_PROMPT.md` wherever the two disagree. Still follow sections 5 (design) and 8 (evidence you may cite) of that file.

**Deadline:** 27 December 2026, 22:30 IST. **Feature freeze:** 27 December, 13:00 IST. ForgeHacks, AI + Cybersecurity track. Five equal criteria: real-world impact, technical implementation and AI use, innovation, execution, presentation.

---

## 1. The product

**One line:** Before you click, pay or reply, check with HoldLine.

**Who it's for.** An older person who gets suspicious messages, calls and payment requests, and one to three people they trust. It works anywhere in the world. Don't present any one country, nationality or culture as the audience.

**The promise, as one loop:**

1. **Check** a message, link, email, screenshot, phone call or payment.
2. **Ask** someone you trust, in one tap, and get a real answer.
3. **Protect** your accounts and devices before the next attack.
4. **Recover** quickly if something has already gone wrong.

**What "real" means here. This is the most important rule in this file:**
- No scripted story, sample case, fictional bank, rehearsal or simulated conversation anywhere in the product.
- Every screen works on the user's own input and saves real results.
- Every alert reaches a real second device. Every check calls a real service or a real rule.
- If something can't be done for real, leave it out and say so. Don't imitate it.
- Test data lives only in `tests/` and `evals/`.

**What a web app can't do. Say this in the README and never imply otherwise:** it can't read someone's texts, listen to calls, block a call, stop a bank transfer or watch the phone in the background. The person has to bring something to HoldLine. So the main design job is making that take one or two taps.

**Prior work to credit.** Second Look (ForgeHacks October winner: forward a message, get a verdict, alert family), CrossCheck (claim checks), Scam Interrupt (questions before a payment) and Wcall (confirm a relative is real) each do one part. HoldLine must win on being complete, working for real, private, and honest about its error rate. Don't claim to have invented any single part.

---

## 2. Rules that always apply

1. **AI reads. Code decides.** The AI finds signals and copies exact quotes. Tested TypeScript chooses every result, alert and next step.
2. **Never say "safe" and never show a scam percentage.** There are exactly three results (section 4.1).
3. **Every signal shown needs an exact quote** that code finds in the original text. Otherwise drop it.
4. **Everything submitted is untrusted.** AI calls get no tools and no secrets, and output is validated with zod. Text that tries to instruct the AI is itself a warning sign.
5. **Never open a suspicious link.** Use RDAP for the domain and hashed Safe Browsing lookups only.
6. **The older person owns their account and circle.** Nobody sees their checks unless they share one or turn on an alert. No hidden monitoring, location, balances, bank logins or read tracking. They can remove anyone at any time.
7. **Real messages go only to an AI provider that doesn't keep or train on them** (section 3).
8. No invented statistics, testimonials or dead buttons. If a service fails, say what wasn't checked and carry on.
9. Not legal, medical or financial advice. Danger to life comes first, with local emergency services.
10. Never print, commit or log secrets, message content or names.

---

## 3. AI that can read real messages for free

There is no budget. The Gemini free tier can't be used for real messages: Google may use them and let people read them. That limit is already enforced in `src/lib/ai/policy.ts`, and must stay.

Add **Cloudflare Workers AI** as the main provider for private text. Its documentation says that standard requests aren't retained after processing (with limited exceptions) and aren't used for training: https://developers.cloudflare.com/workers-ai/platform/data-usage/. The free allowance is 10,000 neurons a day, shared by all users.

- Add `src/lib/ai/cloudflare.ts` next to `claude.ts` and `gemini.ts`, using the `ProviderRequest` and `ProviderReply` types in `call.ts`. The OpenAI-compatible endpoint is `https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1/chat/completions`.
- Start with `@cf/google/gemma-4-26b-a4b-it` (it reads images and is cheap), and compare it with `@cf/openai/gpt-oss-120b` for text. **Test structured output on each model first.** Neither is on Cloudflare's published JSON Mode list, so you may have to ask for JSON, validate it with zod and retry once.
- Provider order for private text: Claude if a key exists, then Cloudflare, then Groq. Use Groq only if `GROQ_ZDR_CONFIRMED=true`, which I set after turning on Zero Data Retention in its console. **Never Gemini.** Keep Gemini only for made-up evaluation text.
- Extend `policyBlock` so each provider declares whether it may receive private text. Keep the tests that prove private text never reaches Gemini, and add the same kind of test for unconfirmed Groq.
- Track neurons used per day in Postgres and keep about 20% back for checks by signed-in people. Keep prompts short. Cache nothing that contains message text.
- **Code checks run first and always.** If the AI is unavailable or out of allowance, the person still gets a result, labelled "We couldn't check everything".
- Update the privacy page to match exactly what the code does. Link each provider's terms with the date you read them.

---

## 4. Features

**Core** items must work on two real phones before any **Later** item starts.

### 4.1 Check (Core, the home screen)

The home page *is* the checker. No sign-up, and no marketing page in front of it. One large box says "What do you want to check?" and accepts:
- pasted text or a link
- up to 3 screenshots or photos (reuse `src/lib/uploads.ts`)
- "Someone called me": five short questions about the call
- "I'm about to pay someone": opens 4.3

**The checks, all in code except the AI reading:**

| Check | How |
|---|---|
| Known dangerous link | Google Safe Browsing v5 `hashes:search`. Send only the 4-byte hash prefix, never the URL. Follow its rules on attribution and warning wording. It's free for non-commercial use only. |
| Look-alike or new website | Existing `checks/domain.ts`, `confusables.ts` and `rdap.ts`. Extend the official-domain list with sourced entries for each supported country. |
| Link tricks | Shorteners, punycode, `@` in the address, raw IP addresses, a real brand name used as a subdomain, visible text that doesn't match the link |
| Things real organisations never ask | Existing `process-rules.ts`, extended with sourced rules: one-time codes, remote access, gift cards, crypto, "safe accounts", secrecy, arrest threats |
| Pressure signals | The AI picks from a fixed list (urgency, secrecy, threat, reward, new bank details, family emergency, romance, investment, job offer), each with an exact quote |
| Instructions aimed at an AI | Existing `text/injection.ts` |

**Exactly three results, chosen by a tested rule table in `src/lib/check/decide.ts`:**

| Result | Heading | When |
|---|---|---|
| `stop` | "Stop. Don't click, pay or reply." | A known dangerous link, a look-alike of an official site, or a request that breaks a sourced rule |
| `check_first` | "Check another way first." | Any pressure signal, payment, login link or request for private details that can't be confirmed |
| `nothing_found` | "We found no warning signs. That doesn't mean it's genuine." | Every check ran and found nothing. If any check failed, use `check_first` with "We couldn't check everything". |

Each result shows up to three reasons in plain words, each with its quote. Then come **one** main action, "Ask someone I trust", "Read this aloud" and "What we checked and couldn't check". The main action is often to contact the organisation using an official route HoldLine has a source for, never the details in the message.

Genuine messages often look alarming. A real bank code that says "never share this code" must not become `stop`. Test this.

### 4.2 My people (Core)

- The older person adds one to three trusted people by link. A relative can also start the setup and send an invitation, but **nothing is active until the older person accepts on their own device**. Show in plain words what that person will and won't see.
- **Make sign-in easy:** the older person gets in through the link with no password, then is offered a passkey (Better Auth passkey plugin). Keep the device signed in. Give them a way back in if they lose it.
- **Ask someone I trust:** one tap sends the check to one or all of their people. The trusted person sees the message and reasons, then answers "Looks fine to me", "Don't do it" or "I'll call you". The answer appears on the older person's screen without a refresh and stays with the check.
- If nobody answers in 10 minutes, ask the next person and show that to the older person. After that, show the official route. Use Vercel Schedules or a check when the page is open; test whichever you choose on the live site.
- **Optional alert, off by default:** "Tell Anna when a check says Stop". Only the older person can turn it on. It shares the result and type, not the message.
- **Is it really you?** (for fake family calls and cloned voices). The older person taps a contact and asks "Are you contacting me right now?" The contact answers on their own signed-in device. Say what it proves: that the answer came from that person's account, not who is on the phone.

**Alerts:** Web Push with VAPID keys. On iPhone, web push works only after the site is added to the Home Screen, so build a clear guided step for that. Lock-screen text never includes message content: "Margaret would like your help". Always offer a WhatsApp, SMS or Copy link as a second route through the existing `ShareBox`, and show honestly whether an alert was sent, failed or was answered.

### 4.3 Pause before you pay (Core)

For any bank and any country. This is the original idea, working on real payments instead of a pretend bank.

- Ask: who is it to, how much, how, what for, and who asked you to. Then up to four follow-ups chosen by code: did they contact you first, did they give you the account details, did they ask you to keep it secret or tell the bank something else, are they on the phone now?
- Large text, one question per screen, typing or voice. Never accuse. Build on `src/lib/together/questions.ts`.
- Code compares the answers with each other, the sourced rules and any earlier accounts (`src/lib/story/compare.ts`), and gives one of the three results.
- **If someone is on the phone or can see the screen, use quiet mode:** a plain, truthful screen with no scam wording, and a discreet "Ask my person to call me" button that sends a real alert.
- Offer a **pause**: "Remind me in 1 hour" or "Ask my person first". Say clearly that HoldLine can't stop the payment and that only the bank can.

### 4.4 Send it from anywhere (Core)

- **Installable app** (manifest and service worker) with a **share target**, so on Android a message, link or screenshot can be shared straight to HoldLine. Say honestly that iPhones don't support this for web apps, and make paste and screenshot excellent there.
- **Forward an email:** each signed-in person gets a private random address on the account's `.resend.app` receiving domain. Verify the webhook signature, fetch the body through the API, run the same checks, save only the result, and send a push alert.
  - Treat the sender as unverified; the secret address is what identifies the account. Let people replace it. Limit the number per day.
  - Free Resend accounts allow 100 emails a day, sent and received combined, and **can't email other people without a verified domain**. So show results in the app and by push. Add email replies and email alerts only if I supply a domain.
  - Tell people that forwarded emails pass through Resend, and state how long it keeps them after checking its documentation.
- A forwarded **bank payment alert** gets one extra question: "Did you mean to make this payment?" "No" opens 4.6.

### 4.5 Protect me (Core)

A guided security check-up, one small job at a time, saved so it can be finished over days. A trusted person can help if invited.

- **Order chosen by code** from a few questions: phone type, email provider, country, whether anyone has ever had remote access.
- **Jobs:** two-step sign-in or a passkey on the main email, then on the bank; updates on; remove remote-access apps they don't use; silence unknown callers and filter spam texts; screen lock; a SIM or carrier PIN where it exists; ask the bank to add a trusted contact and lower transfer limits; agree a family code word.
- Each job has short steps for iPhone and Android, an **official source URL and a `checkedOn` date**, a "Done" button and "Ask for help". Open each official page before writing the steps. Leave out any you can't confirm.
- **Has this password leaked?** Use the Pwned Passwords range API. Hash in the browser and send only the first five characters. The password never reaches our server, and nothing is saved.
- Show "3 of 8 done", not a security score. Offer a check-in every 3 months by push.

### 4.6 It already happened (Core)

Extend Emergency mode (`src/lib/emergency/`) from payments to any attack. It needs no sign-in and no AI, and works offline after the first visit.

- Ask what happened, with more than one choice allowed: I paid; I clicked a link; I gave a password, a code, card details or an ID document; I let someone into my computer or phone; I installed an app; my email or phone number was taken over.
- Code orders the steps by urgency, for example: get off the call, disconnect the device, call the bank, change the email password **from a different device**, sign out other sessions, contact the phone company, report.
- Keep the five country packs and the sourcing rule. Alert a trusted person in one tap. Save the steps done, and feed the existing recovery file.

### 4.7 Help someone who won't believe it (Core, uses what exists)

Keep the case page for relatives: real timeline, people check, story changes, tasks, notes, check it together, recovery file and the printable **call card**.

- **Retire the rehearsal and the sample case:** remove their pages, buttons, API actions, tests and copy. Move the sourced conversation guidance from `METHOD.md` and the move list into the call card. Don't drop database tables; stop using them and note it in `docs/DECISIONS.md`.
- Let a relative turn a shared check into a case with one tap.
- AI drafting of a real case now works through the private provider.

### 4.8 Does it work? (Core)

Keep `/evidence` and replace what it measures. See section 6.

### 4.9 Later, in this order, only when all Core items pass
1. Spanish and Hindi interface.
2. Email alerts from a verified domain.
3. A Chrome extension: right-click, "Check with HoldLine".

**Don't build:** a fake bank or bank API (no bank will connect to it this week), call listening, deepfake detection, a chatbot, automatic reading of someone's messages, location tracking, scores, badges or streaks.

---

## 5. Data and security

- **Default to not storing.** A check's text and images are held in memory only. They're saved, encrypted, only when the person asks someone or adds them to a case, and deleted after 30 days or on request. History keeps the date, type and result.
- Encrypt saved message text and case text with AES-256-GCM, using a key from the environment. Write a test proving the database holds no readable text. Migrate existing rows.
- Check permission on the server for every read and write. Test that: a stranger, a removed contact, and a contact who wasn't asked all see nothing.
- Reuse the 256-bit hashed share tokens in `src/lib/share/`. Opening a link never changes anything; only a button press does.
- Rate-limit by person and by IP address, including for visitors who aren't signed in. Verify webhook signatures, and reject replays.
- Validate push endpoints: https only, known push services only, so they can't be used to call internal addresses.
- Keep the strict Content-Security-Policy, and check that the service worker never caches private pages.
- Update `docs/THREAT_MODEL.md` for: an attacker pretending to be a trusted contact, **a relative using HoldLine to control someone**, a scammer telling the person to remove their contacts, a leaked forwarding address, poisoned messages, a false "nothing found", and alert fatigue.

---

## 6. Proof

1. **Message checks.** `evals/messages/dev.json`: 60 items you write, half scams and half genuine messages that look alarming (real codes, delivery notices, bank fraud alerts, bills, appointment reminders), in at least three languages. `evals/messages/heldout.json`: written by me without seeing the rules. Report **scams given `nothing_found`** and **genuine messages given `stop`** first, because those are the harmful mistakes.
2. **Code only versus code plus AI,** so readers can see what the AI adds.
3. **Attacks on the checker:** at least 15 (instructions to the AI, hidden characters, split links, look-alike letters, text inside images). Report how many changed a result.
4. **Payment questions:** 20 written cases, 10 of them genuine.
5. **Alert delivery:** timed on real devices, including failures.

Never tune on the held-out set. State who wrote each set, the sample sizes, and that this doesn't prove HoldLine prevents losses. Show failures as clearly as successes. Remove the old results from the page but keep the files in git history.

---

## 7. Design changes

Keep the existing look (hold line, Atkinson Hyperlegible Next, calm blue, one warm accent). Change the priorities:
- The older person's screens come first: text 22px or larger, 56px buttons, one decision per screen, no jargon.
- Bottom navigation with four words: **Check, My people, Protect, Help now.**
- Results use words, shape and colour together. Never colour alone.
- Never write "elderly", "victim" or "vulnerable" in the interface.
- Every feature needs designed empty, loading, offline, failed and "nobody answered yet" states.
- WCAG 2.2 AA, checked at 200% text size on a 375px screen.

---

## 8. Phases

At the end of each phase: run typecheck, lint, unit tests and the relevant browser tests in parallel where they're independent; use the feature yourself at 375px and 1280px and fix what looks wrong; commit; update the phase in `CLAUDE.md`; and give me a summary of up to six lines with what works, what doesn't and what you need. Then continue.

| Phase | Finish by (IST) | Done when |
|---|---|---|
| **0. Clear the ground** | 23 Dec, 18:00 | The uncommitted Gemini work is reviewed and committed first; rehearsal and sample case removed; new navigation; `CLAUDE.md` updated with section 2; Cloudflare provider and policy tests working |
| **1. Check** | 24 Dec, 02:00 | Real text, links and screenshots give a result with and without AI; Safe Browsing works; first message evaluation recorded before any tuning |
| **2. My people** | 24 Dec, night | Two phones on the live preview: invite, accept, ask, push alert, answer, escalate, "Is it really you?" |
| **3. Pay, send, recover** | 25 Dec, night | Pause before you pay, quiet mode, share target, email forwarding, every "It already happened" path |
| **4. Protect and secure** | 26 Dec, 18:00 | Check-up with sourced steps, password check, encryption, permission tests, threat model, all evaluations |
| **5. Real use** | 26 Dec, night | Fixes from people I've watched using it, accessibility pass, slow-network and offline tests on the live site |
| **6. Submit** | 27 Dec, 13:00 freeze | Production live, README, architecture diagram, video script, Devpost text |

**If time runs short, cut in this order:** Later items, bank-alert question, 3-month check-in, voice input, email forwarding. Never cut Check, asking a trusted person, Pause before you pay, It already happened, or the evaluation.

At the end of phases 1 to 4, start two review subagents: one for security and privacy, the other using the app as a worried 74-year-old on a phone. Fix what's real and record it in `docs/AGENT_LOG.md`. Never let two agents edit the same files.

**Submission:** judges use the real product. The first screen lets them paste a message of their own with no sign-up, and a second phone can join by link in under a minute. The video (under 3 minutes) shows the real app on two real phones: a text checked, a person asked, their answer arriving, a payment paused, an account protected, then the error rates, including a failure.

---

## 9. Before you start

1. Read `CLAUDE.md`, `docs/DECISIONS.md`, and the code you're about to change. Read the documentation shipped with the installed packages; don't rely on memory.
2. Ask me **once**, in one short list, for what only I can do:
   - `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` (Workers AI permission only)
   - `SAFE_BROWSING_API_KEY` from Google Cloud
   - `RESEND_API_KEY` and the `.resend.app` receiving address, needed by phase 3
   - optional: `GROQ_API_KEY` with Zero Data Retention on, and a domain name
   - approval to create the Vercel project and Neon database, and to deploy a preview
   - approval to create the GitHub repository, and whether it's public

   I'll put keys in `.env.local` myself. Never ask me to paste one in chat. If any service wants a payment card, stop and tell me; I'm not paying for anything.
3. Don't wait for my answers. Build everything that doesn't depend on them. Generate the VAPID and encryption keys locally without printing them.
4. Ask before a production deploy, pushing to a public repository, sending a message to a real person, or anything that costs money.
5. Make sensible decisions on the rest and record them in `docs/DECISIONS.md`.

Start with phase 0 now.
