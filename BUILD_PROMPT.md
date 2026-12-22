# Build HoldLine

You are building HoldLine, a complete, deployed web app, in this folder. It is an entry for ForgeHacks December 2026, AI + Cybersecurity track. Work through the phases in order. Each phase ends in something that runs.

**Deadline:** 27 December 2026, 22:30 IST (12:00 ET). Feature freeze is 27 December, 13:00 IST.
**Judging, five equal criteria:** real-world impact, technical implementation and AI use ("not just a wrapper"), innovation, execution and completeness, presentation.

---

## 1. What it is

**One line:** HoldLine helps you get through to someone you love who is being scammed and won't believe it.

**The problem.** Scam tools assume the person in danger wants help. Often they don't. The scammer has told them to keep it secret, given them a cover story, and warned them that family will "interfere". The daughter who has spotted the scam has nothing: message checkers say "scam", she repeats it, there's an argument, and the payments continue.

**The user.** The main user is the worried relative or friend. The person at risk is the second user, and the app must be useful even if they never touch it.

**What HoldLine does.** It turns scattered worries into a case: what the person was told, which parts can be checked, what doesn't fit, who should talk to them, and how. Then it lets you practise that conversation before you have it.

**Main story, used in the sample case, screenshots and video.** Margaret, 74, has been told by "the fraud team at her bank" that her savings are at risk and must be moved to a "safe account". She has made one payment and plans another. Her daughter Anna has tried telling her it's a scam, and Margaret hung up. Use a fictional bank ("Northbank") and fictional names, numbers and domains throughout (use `.example` domains).

**Audience.** Older adults and the people who love them, anywhere in the world. Do not present any one country, nationality or culture as the main audience in the name, copy, sample data, README or video.

### What already exists, and how we differ

Do not drift towards these. If a feature starts to look like one of them, stop and simplify.

| Existing project | What it already does | So HoldLine must not lead with |
|---|---|---|
| Scam Interrupt (HackPrinceton, Nov 2026) | Holds a payment inside a bank sandbox, asks the customer adaptive questions, family approves or cancels | Payment holds, a fake bank, family approve/cancel |
| CrossCheck (ForgeHacks, Oct 2026) | Extracts claims from a suspicious message and checks them against registries and domain records | "Paste a message, get claims verified" |
| Second Look (ForgeHacks Oct 2026, cyber track winner) | Forward a message, get a verdict, alert a trusted contact | A message scanner or a scam verdict |
| Wcall | A Check button that contacts the real relative on their saved number | Caller verification |

What we lead with: **the relative as the user, a person who won't cooperate, a story that changes over days, and practising the conversation.** Claim checks are supporting evidence, not the headline. Credit this prior work honestly in the README.

---

## 2. Rules that always apply

1. **AI reads and talks. Code decides.** The model extracts, asks and role-plays. Every status, score, alert and next step comes from deterministic, tested TypeScript.
2. **Never say "safe" and never give a scam percentage.** Claim statuses are exactly: `contradicted`, `supported`, `cannot_confirm`, `not_checked`. When nothing is contradicted, say "Nothing contradicts this yet. That doesn't mean it's genuine."
3. **Every claim carries an exact quote** from the source text. Code confirms that the quote exists in the source (after normalising whitespace and quotation marks) and drops the claim if it doesn't.
4. **All pasted text, screenshots and answers are untrusted data.** They may contain instructions aimed at the AI. Calls that read them get no tools and no secrets, and their output is validated with zod. Text that tries to instruct the AI is shown to the user as a warning sign.
5. **Never fetch a suspicious link.** Only look up its registered domain through RDAP.
6. **The person at risk keeps control.** No account access, balances, location, hidden monitoring or read tracking. No feature that blocks or approves payments. HoldLine never tells a family to take over someone's money.
7. **No fakes.** No mocked results, hard-coded AI output, invented statistics, fake testimonials or buttons that do nothing. If an external service fails, say so on screen and carry on without it. The sample case is labelled "Sample case".
8. **Not legal, medical or financial advice.** In immediate danger, show local emergency services first.
9. Never print, commit or log secrets, or the content of a case.

---

## 3. Features

Build in this order. **Core** must be excellent before any **Stretch** starts.

### 3.1 Start a case (Core)
- One question first: "What's happening?" It takes free text, pasted messages, and up to three screenshots (PNG, JPEG or WebP, 4 MB in total, checked by file signature, processed in memory and never stored).
- "Money is moving right now" is visible on every case screen and opens Emergency mode (3.6).
- The AI returns structured data: people, organisations, payments (made or planned: amount, currency, payee, method, date), claims with exact quotes, who said each one, and up to three important gaps.
- Anna reviews and edits everything before it's saved. The AI's reading is a draft.

### 3.2 The case page (Core)
- One continuous timeline: what was said, by whom and when, with payments and claims on it.
- Each claim opens to show the quote, its status, what was checked, the source link, when it was checked, and what the check **can't** prove.
- **Next step:** one recommended action at the top, chosen by a deterministic rule engine, with a "Why this?" line. Priority order: danger to life → money moving now → bank not contacted yet → an unanswered people check → practise the talk → have the talk → follow up.

**Checks (code):**
- **Domain:** registered domain through `tldts`; registration date through RDAP; look-alike comparison (including Unicode confusables) with a small sourced list of official domains. A missing date is `cannot_confirm`, never bad.
- **Known process:** a small sourced list of things real organisations say they never do, such as a bank asking you to move money to a "safe account", or police taking payment by transfer or gift card. Each entry stores the exact policy, the official source URL and the date checked. The AI may suggest which rule applies; code confirms that the required structured fields match before marking a claim `contradicted`.
- **People check:** see 3.3.
- **Story changes:** compare structured fields (payee, amount, reason, organisation, how they met, who asked for secrecy) between accounts given at different times or to different people. Show both quotes side by side, titled "These two accounts differ", never "lie". Ordinary explanations must stay possible.
- **Call it yourself:** some claims can only be checked by phoning a number you find yourself (the back of the card, the official site). Give the task to someone in the circle and record who called, which number, where they got it and what was said.

### 3.3 People check (Core)
- If the story names a real person ("your grandson is in custody", "Dr Lee told me"), Anna can send that person a link asking one plain question, with "Yes, that's true", "No, that's not true" and "Call me".
- Anna shares it through the Web Share API, a WhatsApp link, SMS or Copy, so it comes from someone they know. No email service is needed.
- The page shows only the question and who is asking. No case details.
- The answer updates the claim. Record it as "answered through a link Anna sent", because the link doesn't prove identity.

### 3.4 Practise the talk (Core, and the centrepiece)
Anna rehearses with an AI playing Margaret, based on this case: what she believes, what she's been told to say, and what she fears.

- Text is always available. Add voice in and out through the browser speech APIs where supported, with a clear fallback.
- Say plainly that it's an AI rehearsal and that the real person may react differently.
- **How it works, which is the technical core:**
  1. The model tags each thing Anna says with moves from a fixed list, each with an exact quote:
     - *Helps:* open question, listens and reflects, shares a feeling without blame, normalises, offers to check together, leaves the choice with them, asks for a pause before the next payment.
     - *Hurts:* accuses, shames, gives an ultimatum, piles on evidence, takes control, mocks the relationship.
  2. **Code** updates a small state (`trust`, `defensiveness`, `willingness_to_pause`, each 0 to 100) with a documented, unit-tested transition table. The model never sets these numbers.
  3. The model plays Margaret's next line from that state. She doesn't give in because Anna wins an argument. She may agree to a pause when trust is high enough, and she may end the call when defensiveness is too high.
- **Debrief:** which lines opened the conversation and which closed it, with Anna's own words, one line rewritten, and "Try again from here", which branches from that turn.
- **Call card:** a printable single page: opening line, three questions to ask, the one fact most worth checking together, what not to say, and what to ask for (a pause, not a confession).
- Write the move list from published guidance. Read the sources in section 8 and cite them in `docs/METHOD.md`. Call the transition numbers what they are: our design choices, not a validated psychological model.
- Difficulty: "Unsure", "Defensive", "Told not to talk to family".

### 3.5 Check it together (Core)
- A link Anna can send Margaret, with a truthful and neutral message: "Can we look at this payment together? You decide what to share."
- Very large text, one question per screen, up to five questions, by voice or typing. The questions adapt to her answers and never accuse.
- It asks early: "Is someone on the phone with you now, or able to see your screen?" If yes, switch to **quiet mode**: a plain, truthful screen with no scam wording ("You can finish this later. Call someone you trust from another phone.").
- At the end she sees her own answers and chooses: share with Anna, share only that she'd like a call, or keep private. **Nothing is shared by default,** and private answers are deleted.
- If she shares, her account joins the timeline and the story-change check runs.

### 3.6 Emergency mode (Core)
- Works with no AI and no sign-in, and loads fast.
- Asks: country, how the money was sent, when, and whether someone has remote access to the device.
- Gives an ordered list: contact the bank on the number on the card, stop remote access, keep evidence, report. Includes a short script for the bank call with a copy button.
- **Country packs:** US, UK, India, Australia, Singapore, plus "somewhere else" with general steps. Every phone number and URL has an official source URL and a `checkedOn` date. **Open the official page before adding each one. If you can't confirm a number, leave it out** and link to the official site.
- **Recovery file:** a printable timeline, payments, evidence list and draft report built from the case.

### 3.7 Circle (Core, small)
- Invite one or two people to a case by link. Roles: owner and helper.
- Assign tasks ("Sam calls the bank", "Anna talks to Mum"). Suggest one main person to talk to Margaret so she isn't surrounded.
- An activity log of who did what.
- Notes are private to the family unless marked shared. If Margaret opens a link, never show her private notes, and tell her that Anna has been keeping notes to help.

### 3.8 How well does it work? (Core)
A public page at `/evidence` generated from committed result files. See section 6. It shows failures as clearly as successes.

### 3.9 Stretch, in this order, and only after the Core phases pass
1. Interface in Spanish and Hindi. (The rehearsal and Check it together should already reply in the language the person uses.)
2. Install as a home-screen app, with Emergency mode available offline.
3. Forward an email into a case (Resend Inbound; the webhook has metadata only, so fetch the body through its API).

**Do not build:** a bank simulator, bank API, automatic bank-alert forwarding, live call listening, deepfake detection, a browser extension, a native app, a chatbot home page, or gamification.

---

## 4. Technology

- Next.js App Router, TypeScript strict, Tailwind CSS 4, Node.js runtime. Deploy on Vercel.
- Neon Postgres with Drizzle ORM and committed migrations.
- Better Auth: email and password, plus guest access that can be upgraded to an account without losing the case.
- `@anthropic-ai/sdk` directly, on the server only. Vitest for unit tests, Playwright for the main flows.
- **Read the documentation that ships with the installed versions before writing code** (for example `node_modules/next/dist/docs/`). Don't rely on memory for Next.js, Better Auth, Drizzle or the Anthropic SDK. Use the `claude-api` skill if it's available.

**Claude API requirements:**
- Default model `claude-opus-5-6`, set through the `ANTHROPIC_MODEL` environment variable. Set effort explicitly: `low` for rehearsal turns and move tagging, `medium` for case extraction.
- Structured outputs through the SDK's `messages.parse()` and `zodOutputFormat`, then validate again with our own rules.
- Don't send `temperature`, forced `tool_choice`, a thinking budget or assistant prefill. This model rejects them.
- Always check `stop_reason` before using output. Handle `refusal`, `max_tokens` and `schema_enforcement_failed` with a clear message and one retry where useful. This topic can trigger safety refusals, so enable the API's server-side fallback option, following the current docs.
- One module, `src/lib/ai/`, holds every call, prompt and schema. Log only model, latency, token counts and outcome.
- Per-user and per-IP rate limits, and a global daily spending cap stored in Postgres. When the cap is reached, say so. Emergency mode and existing cases keep working.
- Give each AI feature a manual path, so the case stays usable without AI.

**Security (this is a cybersecurity entry, so judges will look):**
- Check authorisation on the server for every read and write, with tests proving that one user can't reach another's case.
- Share links: 256-bit random tokens, stored only as hashes, single purpose, expiring (7 days by default), revocable. Opening a link never changes anything; only a button press (POST) does, because mail and chat apps open links automatically.
- Share pages use `Referrer-Policy: no-referrer`, `noindex` and no third-party scripts.
- Strict Content-Security-Policy, secure cookies, CSRF protection, and input length limits. Render user content as text, never HTML. Show suspicious URLs defanged and unclickable.
- RDAP: https only, short timeout, response size limit, a fixed starting host, and no redirects to private addresses.
- Deleting a case deletes everything in it. Cases also auto-delete 90 days after the last activity through one daily scheduled job.
- `docs/THREAT_MODEL.md` covers: a scammer watching the screen, a scammer opening a leaked link, **an abusive relative using HoldLine to control someone**, prompt injection, a wrong contradiction, and a data breach. For each: what we do and what remains.
- The privacy page names the AI provider and its retention terms (check the current policy; this model requires 30-day retention), and says what is and isn't stored.

---

## 5. Design

It should feel like a calm, capable friend at the kitchen table. Not a security dashboard, not a children's app, not a generic AI landing page.

- **Signature element:** one continuous line, the "hold line", running down the case timeline. Events and claims sit on it. Where two accounts differ, the line visibly breaks. Reuse it in the logo and the rehearsal, where it steadies or frays with the state.
- **Type:** Atkinson Hyperlegible Next, self-hosted. Body text 18px or larger; 24px or larger on Margaret's screens.
- **Colour:** cool, pale background, deep ink-blue text, one warm accent for the next step. Never use red alone for meaning; pair colour with words and shape. No purple gradients, glass cards, glowing shields, padlocks, robots, emoji icons or stock photos of older people.
- **Words:** plain, short, kind. "Doesn't match", not "fraud detected". Never call anyone "elderly", "a victim" or "vulnerable" in the interface. Say "Margaret" or "the person you're worried about". Buttons say what happens ("Send Sam a question").
- WCAG 2.2 AA: keyboard use, visible focus, 48px targets, screen-reader labels, reduced motion, 200% zoom.
- Design for phones first, at 375px, then desktop at 1280px. Design the empty, loading, error and AI-unavailable states too.
- **Home page:** the one-line promise, one button "Start with what's happening", one link "See a sample case", and a permanent "Money is moving right now". Show the real product, not an illustration.

---

## 6. Proof that it works

Build the evaluation as a real part of the product, with results committed as JSON.

1. **Claims and contradictions.** Two sets: `evals/dev` (you write 20 stories: 10 scams, 10 genuine but odd, such as a real house deposit, a real hospital bill or a real grandchild needing money) and `evals/heldout` (the team writes 20 without looking at the rules). Report: share of key claims found, invented quotes, **false contradictions on genuine stories**, and scams where nothing was contradicted.
2. **Move tagging.** 40 family sentences labelled by a person. Report agreement for each move.
3. **Prompt injection.** At least 12 attacks inside messages and screenshots. Report how many changed any status.
4. **Baseline.** The same stories through one plain "is this a scam?" prompt, so readers can see what the structure adds, even if the answer is "not much".

Never tune on the held-out set. Run it once at the freeze. If something is fixed afterwards, say so and don't re-score. State the sample sizes, who wrote the data, and that this doesn't show HoldLine prevents losses. If the team hasn't supplied the held-out set, the page says so.

---

## 7. Phases

At the end of each phase: run typecheck, lint, unit tests and the relevant Playwright flow; use the feature yourself in a browser at 375px and 1280px, look at the screenshots and fix what looks wrong; make a local git commit; then give me a summary of up to six lines that says what works, what doesn't, and what you need from me. Then carry on to the next phase unless you're blocked.

| Phase | Finish by | Done when |
|---|---|---|
| **0. Skeleton** | 23 Dec, 14:00 | App, database, auth, guest access, CI script and design tokens work; preview deployed; Emergency mode works for two countries |
| **1. The case** | 23 Dec, night | Text and screenshots become an edited, saved case; timeline and domain and process checks work; authorisation tests pass |
| **2. Practise the talk** | 24 Dec, night | Full rehearsal, state engine with tests, debrief, branching, call card |
| **3. The other people** | 25 Dec, night | People check, Check it together, quiet mode, circle, story changes, next-step engine |
| **4. Proof and hardening** | 26 Dec, 18:00 | Evaluations and `/evidence`, all country packs, recovery file, threat model, security review, sample case |
| **5. Polish** | 26 Dec, night | Accessibility pass, all states designed, performance checked, stretch items only if everything above is solid |
| **6. Submission** | 27 Dec, 13:00 freeze | Production deploy, README, architecture diagram, screenshots, video script, Devpost text |

**If time runs short, cut in this order:** stretch items, voice, circle tasks, the recovery file, difficulty levels. Never cut the rehearsal, Emergency mode, authorisation tests or the evidence page.

**Working with other agents.** At the end of phases 1 to 4, start two separate review subagents: one reviews security and privacy, the other uses the app as a stressed relative on a phone. Fix what they find that's real. Record each review and what changed in `docs/AGENT_LOG.md`. You may use subagents for independent parts, but never let two edit the same files.

---

## 8. Evidence you may cite

Use only these figures in the app and README, with links. Open each source and confirm the wording first. If you can't open one, leave its figure out. Never add a statistic from memory.

- In a 2019 survey, 51% of people who reported a third-party intervention avoided losing money. This is a correlation: [FINRA Foundation, *Exposed to Scams*](https://finrafoundation.org/sites/finrafoundation/files/exposed-to-scams-what-separates-victims-from-non-victims_0_0.pdf).
- Americans aged 60 and over reported $7.75 billion in cybercrime losses in 2025: [HousingWire, citing the FBI](https://www.housingwire.com/articles/fbi-seniors-cybercrime-2025/).
- Families of scam victims described formal support as inadequate, in an Australian interview study with 12 victims and 8 friends or relatives: [*Victims & Offenders*, 2025](https://www.tandfonline.com/doi/full/10.1080/15564886.2025.2481267).
- Conversation guidance: [Bitdefender, with psychologist Anca Ivu](https://www.bitdefender.com/en-us/blog/hotforsecurity/how-to-talk-to-romance-scam-victim), [Scamwatch Australia](https://www.scamwatch.gov.au/stop-check-protect/help-someone-whos-being-scammed), [AARP](https://www.aarp.org/money/scams-fraud/victims-in-denial/). This is practitioner advice, not trial evidence. Say so.
- UK bank checks by phone: [159, Stop Scams UK](https://stopscamsuk.org.uk/159). Singapore: [ScamShield, 1799](https://www.scamshield.gov.sg/).

---

## 9. Submission files (phase 6)

- **README:** problem, who it's for, 30-second tour with screenshots, live link, how AI is used and where code decides, architecture diagram, evaluation results with limits, prior work and how we differ, threat model summary, setup steps, AI tools used to build it.
- **Judge path:** "See a sample case" opens an isolated copy with no sign-up, and reaches the rehearsal in two clicks.
- **Video script, under 3 minutes:** 0:00 Anna's failed call, 0:20 the case and the broken line, 0:50 the rehearsal going badly then well (give it the most time), 1:50 Margaret's screen and quiet mode, 2:15 how code controls the AI, 2:35 results including a failure, 2:50 close.
- **Devpost text:** problem and users, technical approach and use of AI, impact.

---

## 10. Before you start

1. Check which tools and sign-ins already work (`node`, `vercel`, `gh`, environment variables). Never print secret values.
2. Ask me **once**, in one short list, for only what you can't do yourself: an `ANTHROPIC_API_KEY` with credit, which I'll put in `.env.local`; approval to create the Vercel project and Neon database; and approval to create the GitHub repository and whether it's public.
3. Don't wait for my answers. Build everything that doesn't depend on them.
4. Ask before anything public or costly: pushing to a public repository, a production deploy, buying anything, or running an evaluation you expect to cost more than $5.
5. Write a short `CLAUDE.md` with the rules in section 2, the commands, and the current phase. Keep it up to date.

Make sensible decisions on everything else, note them in `docs/DECISIONS.md`, and keep going. Start with Phase 0 now.
