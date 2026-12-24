# Agent reviews

At the end of phases 1 to 4, two separate review agents run: one on security and privacy (read-only code review), one using the app as a stressed relative on a 375px phone. This log records what they found and what changed.

## Phase 1 — 22 Dec 2026

### Security and privacy review
Confirmed: every case read and write goes through `requireCaseAccess`; no IDOR found; AI calls have no tools; no `dangerouslySetInnerHTML`; screenshots never stored; no env files tracked; guest transfer runs before Better Auth deletes the anonymous user.

| # | Finding | Severity | What changed |
|---|---|---|---|
| 1 | Drizzle errors include query parameters, so a failed insert (e.g. text with a NUL byte, or a DB timeout) could write case text into server logs | Medium-high | NUL bytes stripped in `DraftSchema` and form reads; every case server action wrapped in `guarded()`, which logs only an error code and throws a plain message |
| 2 | Injected text could make the model "transcribe" a fake screenshot source; a literal `</source>` could break the delimiter | Medium | Screenshot text is dropped unless images were really uploaded; source tags now use a random per-request name |
| 3 | Non-Latin look-alike domains were never looked up in RDAP and the page said "reserved example address" | Medium | Punycode used for RDAP; `.example` has its own `reserved` reason; summary shows both forms |
| 4 | Any real official domain inside a quote made the claim "Matches" | Medium | An official address now gives `cannot_confirm` with "Scammers often mention real addresses"; tests added |
| 5 | Save and re-check had no rate limit (RDAP fan-out, DB filling) | Medium-low | Per-user limits: 30 saves/hour, 60 re-checks/hour |
| 6 | Private-address list gaps; any port allowed on redirects | Low-medium | Added 198.18/15, 192.0.0/24, NAT64, 6to4, fec0::/10, `::a.b.c.d`; port 443 only, no userinfo. **Remaining:** DNS rebinding between check and fetch (documented in the threat model) |
| 7 | Deleting a guest would orphan case data | Low | `disableDeleteAnonymousUser: true` |
| 8 | Guest transfer could collide with an existing membership | Low | Duplicate membership removed first, owner role kept |
| 9 | Duplicate source keys allowed | Nice to have | Schema now requires unique keys |
| 10 | Quotes and source text not defanged; iOS auto-links numbers | Nice to have | `defangText()` on display; `format-detection` off |
| 11 | `x-forwarded-for` spoofable off Vercel | Note | Accepted: deployed on Vercel only |
| 12 | Spend cap can overshoot with parallel calls | Note | Accepted for now; cap is a backstop, per-user limits apply first |
| 13 | rdap.org receives suspicious domains | Note | Stated on the privacy page |
| 14 | Default model differs from spec | Note | Already in DECISIONS; waiting for an API key to confirm `claude-opus-5-6` exists |

### Phone review (stressed relative, 375px)
| # | Finding | What changed |
|---|---|---|
| 1 | Emergency phone numbers were ~30px tap targets | Every number is now a full-width "Call …" button (48px+) |
| 2 | Payments without a source didn't show on the timeline; planned payments weren't highlighted | Fixed; next step now says "Tell the bank before the next payment goes" when one is planned |
| 3 | "See what to say to the bank" opened a blank form with no way back | Emergency mode pre-fills from the case and has "Back to …'s case" |
| 4 | Bank script assumed the account holder was calling | "Who is calling the bank?" choice with a relative-on-speaker script |
| 5 | Review step fiddly on a phone; error showed before typing; key fields hidden | "Make these words a claim" from a text selection; error only after typing; "Who they say they are" and "What they asked for" visible; decimal keypad for amounts |
| 6 | Check quoted "Ulster Bank" when the caller claimed another bank | Shows a general statement first, then "For example, Ulster Bank says…" |
| 7 | No route to practising the talk | Phase 2 (in progress) |
| 8 | Privacy and evidence pages were placeholders | Privacy page written in full; evidence page is Phase 4 |
| 9 | Confusing labels ("What you were told · from Anna", "The sender") | "Notes by Anna", "Message Mum received"; screenshot picker hidden when AI is off; first-name field explains why |
| 10 | No sample case link; small footer links | Footer and header links now 48px; sample case is Phase 4 |
| 11 | Radio circles shrink; "Remove" on the person themselves; delete sits in the main flow | Fixed; delete moved into "Case settings" |

## Phase 2 — 22 Dec 2026

### Security and privacy review
Confirmed: no IDOR in rehearsals (every lookup scoped by case and rehearsal id), Rule 1 holds (state and outcome only from `applyTurn`; tags must match the enum and quote), inputs capped, Phase 1 fixes all present.

| # | Finding | Severity | What changed |
|---|---|---|---|
| 1 | Scammer-written quotes became persona text inside the system prompt, unmarked | Medium | Persona and transcript moved into the user message inside random-name tags, marked as untrusted background; the model is told never to read out numbers, addresses or say anything is genuine; persona editor open by default; replies defanged on display |
| 2 | No tests that another user can't reach rehearsals, branches, rewrites, call card | Medium-low | Added to `tests/integration/authz.test.ts`, including a rehearsal id passed through another case |
| 3 | Start, branch and scripted turns had no rate limit; call card ran one query per rehearsal | Medium-low | 30 starts or branches/hour, 150 turns/hour, 20 rewrites/hour per user; call card uses one query over the last 10 practices |
| 4 | Rewrite could be re-requested repeatedly, in scripted mode or before finishing | Low-medium | Server returns the stored rewrite, and refuses unless the practice is finished and uses AI |
| 5 | Double submit could write duplicate turn numbers | Low | Unique index on (rehearsal, turn number); a race now fails safely |
| 6 | Manual move marks accepted in AI mode | Low | Accepted (it only affects the relative's own practice). The UI asks for honest marking |
| 7 | Practice is visible to all case members | Low | Said on the setup screen |
| 8 | Fixed `<line>` tags; newlines could fake transcript lines | Low | Random tag names; whitespace collapsed in the transcript |
| 9 | NUL bytes in persona | Low | Stripped |
| 11 | 3-character quotes could back a move | Nice to have | Move quotes must be at least two words |

### Phone review (stressed relative, practice without AI)
| # | Finding | What changed |
|---|---|---|
| 1 | `/method` scrolled sideways at 375px | Table sits in its own scrolling region; the page no longer overflows |
| 2 | Scripted replies ignored what was said and repeated | Replies now chosen by the kind of line said (hurt, question, feeling, check) and the state, and never repeat within a practice |
| 3 | Ticking moves was unexplained self-scoring | Grouped under "Things that help" and "Things that push them away", each with a one-line description, plus "Be honest: ticking a box doesn't make it happen" |
| 4 | Numbers and deltas felt like a game score | Rehearsal shows a sentence about how the person feels, plus the hold line; debrief says "Made her more guarded" or "Helped her open up"; numbers stay on `/method` only |
| 5 | A line that raised defensiveness was listed as "opened" | "Opened" now requires trust up or defensiveness down |
| 6 | No-AI rewrite was the same canned line | Specific swap for each harmful move; only lines from the current try are considered |
| 7 | Setup said "AI" when it wasn't available | Intro depends on whether the AI is available |
| 8 | Call card questions weren't questions; check line was generic | Only real questions from practice; the check line uses the case's own claim |
| 9 | Literal "[ends the call]" | Removed from display; the banner says it |
| 10 | "victim" on `/method` | Reworded |
| 11 | Small link, raw `“` in a tip | Fixed |
| 12 | Next step couldn't know money had gone unless a payment was entered | New fact: "Has any money gone, or is a payment planned?" feeds the next step |

## Phase 3: The other people (2026-12-22)

Two review subagents read the Phase 3 code at commit 716303c. One reviewed security and privacy, and one read the screenshots as Anna (on a phone), Margaret and Tom. Fixes are in the commit after it.

### Security and privacy review
No high-severity findings. The reviewer confirmed:
- Every case-scoped id is checked against the case.
- Tokens are 256-bit and stored hashed.
- Consuming a link is one atomic update, so a link can't be used twice.
- Opening a link changes nothing.
- No read tracking.
- Public paths make no AI calls.
- Logs carry no case content.

| # | Finding | Severity | What changed |
|---|---|---|---|
| 1 | Shared notes showed before the "is someone watching?" question | Medium | The watch question is now the first screen. It shows only the person's name, with no notes and no asker. Quiet mode says "This link will still work later" |
| 2 | A scammer holding the link could answer "Yes" and mark a claim supported | Medium | Kept the spec's mapping (yes→supported). The share box now says "Send it to a number you already had…, never one from a message or a caller". The next step says "A link can't prove who answered". Every link check carries "What this can't prove: who pressed the button" |
| 3 | Answers shared through "Check it together" were shown as the person's own words | Low | Labelled "What Mum shared through a link (a link can't prove who typed it)" |
| 4 | A removed helper's links kept working | Low | Removing a helper turns off their open links and clears their tasks and main-talker role. Integration test added |
| 5 | "Turned off a link" was logged even when nothing changed | Low | Logged only when a row changed |
| 6 | Share URLs could be built from the Host header | Low | In production, share links are built only from `BETTER_AUTH_URL`; otherwise it fails closed |
| 7 | "feels safe with you" in the rehearsal (rule 2 wording) | Low | Now "feels at ease with you" |

Not changed: helpers can turn off any link in the case. That's deliberate for a small family circle and is recorded in the threat model.

### Phone review (Anna, Margaret, Tom)
| # | Finding | What changed |
|---|---|---|
| 1 | Notes before the watch question | See security #1 |
| 2 | Tom's question had two greetings, used "Mum", and described him in the third person | Neutral default: "Have you been in touch with Mum in the last few days, about money or anything urgent?" The field hint says to write it the way they'd say it ("Gran" rather than "Mum") |
| 3 | The share-box note was wrong for invites and for Mum's link, and "only once" sounded like opening it would use it up | Note varies by link type: "It can be used once and stops working after 7 days. Opening it doesn't use it up. You can turn it off any time." |
| 4 | Next step said a question "can settle it" | "can help check it. A link can't prove who answered" |
| 5 | Next step went to the timeline, where the button was hidden in a closed claim | Links to `#claim-<id>`. That claim opens by default until someone has been asked |
| 6 | "Question 1 of 4" then "5 of 5" | "Question n · up to 5" |
| 7 | "has been keeping notes" felt like a file on her | "You'll only ever see notes that Anna chooses to share with you." |
| 8 | The gentle question on differences sounded like a cross-examination | "I've got a bit muddled. Is it X or Y? Can you help me understand?" |
| 9 | "payment" in the Check it together message could alert a scammer watching | Not changed: the spec sets this wording. Noted for the threat model |
| 10 | "Call me, Anna" read like a sign-off | "Please call me" |
| 11 | Turning off a link or removing a helper happened on one tap | Asks first, and says what the other person will see |
| 13 | "Keep this private" didn't say the link still works | "…or open this link again within 7 days if you change your mind." |

## Phase 4: Proof and hardening (2026-12-22)

Two review subagents read the app at commit 19dd887. One did the spec's whole-app security review. The other read the phone screenshots as Anna and as a judge with 3 minutes.

### Security review
The reviewer confirmed:
- Each sample copy is isolated to the visitor who made it.
- Every server action and page checks authorisation.
- The injection patterns can't be made slow by crafted text (tested with 100k-character inputs).
- Logs contain no case content.
- The CSP and headers are in place.
- The threat model matches the code.

| # | Finding | Severity | What changed |
|---|---|---|---|
| 1 | The new brand rule marked nhs.net and firms like "ssa-architects" as look-alikes (contradicted) | Medium | Three-letter names (nhs, irs, ssa, dwp, ftc) now give "can't confirm" with a neutral summary. I couldn't confirm nhs.net on an official page, so it isn't added as official. Tests added; the threat model notes the remaining risk |
| 2 | `handleSchedule` doesn't authenticate, so the purge route might be reachable from outside | Medium | Limited to 4 runs an hour; the comment is corrected; a threat model entry was added; a forged-header test is on the deploy checklist |
| 3 | The recovery file only defanged quotes, and `defang` turned "Mrs. Smith" into "Mrs[.] Smith" | Low/Medium | Every free-text field goes through `defangText`. Test added |
| 4 | Sample copies could fill the database; a failure mid-build left half a case | Low | 10 per IP an hour in production; deleted after 7 idle days; deleted if the build fails. Test added |
| 5 | Guest purge used `user.updatedAt`, which Better Auth doesn't bump | Low | Now uses the latest session use |
| 6 | Some Australian numbers come from the Australian Banking Association, not government pages | Low | Kept: the government pages returned 403 (see DECISIONS.md). I confirmed that IC3's page says "call 911 or your local police" |

### Phone and judge review
| # | Finding | What changed |
|---|---|---|
| 1 | The case page was about 11 phone screens long | New order: next step, tools, "These accounts differ", timeline, gaps, Check it together. The facts form (open while money status is unknown), links, add account, add event and activity now fold away with Show/Hide |
| 2 | Judges would click "See what to say to the bank" instead of the rehearsal | The sample banner has a primary "Try the main feature: practise talking to Margaret →" button |
| 3 | The recovery timeline was out of date order | Labelled "In the order things were added to the case, with the dates people gave". Free-text dates aren't parsed, to avoid guessing |
| 4 | The draft report couldn't be sent as written | It opens with [your name], [relationship], [phone] and [bank, account ending]. Statuses are in plain words a bank will understand. "listed below" is removed |
| 5 | "No" to "bank told?" still showed as unknown | Handled as its own case |
| 6 | The payments table was cut off at 375px | Stacked cards on phones; the table stays for print and wider screens |
| 7 | Headline numbers were after tuning | Labelled "(after fixes)", with "First, untuned run" under every stat, and a new limits bullet |
| 8 | Undercounted unrun AI parts; technical wording | All 4 are counted; the "not run" text is in plain words; the command moved to the README |
| 9 | The emergency number only appeared after all four answers | Shown as soon as a country is picked |
| 10 | India was confusing | 1930 is only in the report step. UPI is added as a payment method. The missing emergency number is explained |
| 11 | The bank script said "It was by…" before any payment | "It would be by…". The caller defaults to "relative" when you arrive from a case |
| 12 | The sample banner said "written by the HoldLine team (not by AI)", but the AI builder wrote it | Now "written in advance for HoldLine" |
| – | The sample button could hang on an error | try/catch with a plain message |
| – | The dev-mode badge shows in screenshots | Noted for Phase 5: final screenshots from a production build |

## Product Phase 1 (Check): reviews, 23 Dec 2026

Two read-only review agents. Every fix below has a test unless marked.

### Security and privacy

| # | Finding | Action |
|---|---|---|
| 1 | High: an AI quote could cut "Never" off "Never share this code", turning a genuine code text into Stop | Fixed. An AI-reported rule is Stop only if the code rule fires on the whole sentence the quote sits in; otherwise it's "Check first" (`possible_rule`). |
| 2 | High: real addresses (microsoftonline.com, icicibank.com, paypalobjects.com, santanderbank.com…) were look-alikes, so genuine messages got Stop | Fixed. A brand name plus other words is "Check first" (`brand_mention`); only spelling tricks, other-alphabet letters, a brand used as the start of someone else's address, or a brand before "@" stay Stop. Scams given Stop on dev fell from 15 to 13; no genuine message gets Stop. |
| 3 | High: the AI's "screenshot text" was used even when no screenshot was sent | Fixed: only used when pictures were sent. |
| 4 | Medium: a picture alone could be "nothing found" | Fixed: always at least "Check first", with a plain reason. |
| 5 | Medium: everyday words ("Don't worry, just tell me the code", "Anna please send…") switched off rules | Fixed: a negation must be a whole word, at most one word before the verb, with no comma between. |
| 6 | Medium: one visitor could use up the shared free AI allowance; IPv6 per-address limits are easy to dodge | Fixed: IPv6 grouped by /64; one hourly ceiling for all visitors and guests; neurons reserved before each Workers AI call. Vercel BotID not added (would need deploy-time setup). |
| 7 | Medium: privacy page said providers "don't keep" text (Claude keeps up to 30 days); rate counters held raw IPs | Fixed: wording now "don't train on it" with each provider's retention; counter keys are a keyed hash. |
| 8 | Low/medium: the AI could label any phrase an attack on the checker | Fixed: needs the code detector or words that address an AI or checker. |
| 9 | Low: raw-IP links weren't defanged in quotes | Fixed. |

### A worried 74-year-old on a phone

| # | Finding | Action |
|---|---|---|
| 1 | A genuine bank alert ("we've blocked a payment") was told "It asks for a payment"; a Lloyds look-alike wasn't flagged | Fixed: only requests for money count. Lloyds Bank added (its homepage named it on 23 Dec). A Lloyds name-plus-words address is "Check first", by design (security #2). |
| 2 | "We couldn't check everything" and "can't say we found nothing" sound broken; lowercase "google's" | Reworded: "Some of our checks aren't switched on today, so this answer is less certain." The headings stay as the spec fixes them. |
| 3 | At 200% text the bottom bar covered the footer and pages scrolled sideways | Fixed: the bar is sticky in the page flow; grid items and long words can shrink and wrap; permanent 200% test at 375px (`tests/e2e/zoom.spec.ts`). |
| 4 | A picture that couldn't be read gave no instruction | Fixed: "We couldn't read your picture. Please type or paste the words from it" comes first. |
| 5 | Jargon: "(AI)", "registry", "Not needed", "Look-alike" | Reworded throughout. "OTP" stays inside Santander's verbatim quote. |
| 6 | Advice is the same for every organisation; no "report it" step | Partly: when a known organisation is found, the action names its real address. A sourced reporting step per country is not done yet (needs official numbers, e.g. UK 7726, confirmed on an official page). |
| 7 | Focus lost between call questions | Fixed: focus moves to each question. |
| 8 | Some text under 22px and targets under 56px | Fixed for quotes, result label, header, footer links and the Remove button. |

## Product Phase 2 (My people) reviews, 23 Dec 2026

Two read-only subagents; neither edited files.

### Security and privacy

| Sev | Finding | Outcome |
|---|---|---|
| Medium | The three-person cap and the duplicate check could race: two links accepted at once both pass | Fixed: per-holder advisory lock inside the accept transaction, plus a partial unique index on the active pair. Integration test accepts two links concurrently. |
| Medium | Guest upgrade didn't move My people tables, stranding a circle the older person couldn't manage | Fixed: trusted_contact, people_invite, ask, push_subscription, check_history added; duplicate or self connections ended first. New test reads every foreign key to `user` from the database and fails if one isn't transferred. |
| Medium | An invitation link is a bearer token: whoever opens a forwarded link becomes "Anna" | Fixed: a link the older person sent needs a 6-digit code, shown to the new contact and typed by the older person after a call they make. Unconfirmed people are never asked or alerted; 5 wrong codes cancel it. A relative's invitation, accepted on the older person's own phone, warns "Only accept if you know them". |
| Low-Med | The result a helper sees comes from the older person's client, shown as "HoldLine said" | Relabelled "What HoldLine showed Mum". Re-running the check server-side was rejected (doubles AI spend); see DECISIONS. |
| Low | Push subscription survives sign-out | Fixed: sign-out removes this phone's subscription. |
| Low | Answers accepted after 30 days; every repeat answer pushes | Fixed: age check; push only when the answer changes. |
| Low | Names could carry bidi/zero-width characters | Fixed in cleanName. |
| Low | Notification URL check accepted `//host` | Fixed in send.ts and sw.js; the service worker only opens same-origin pages. |
| Low | Used invites and ended connections kept names forever | Fixed: purged after 90 days. |
| — | Passkey rpID is the production host, so passkeys don't work on preview URLs | Accepted; noted. |

### A worried 74-year-old on a phone (and her daughter)

| # | Finding | Outcome |
|---|---|---|
| 1 | Join page grammar ("you chooses") | Fixed: separate wording per role |
| 2 | "Looks fine" / "I'll call you" gave no next step | Fixed: "That's their view, not a guarantee…"; "Until they do, don't click, pay or reply" |
| 3 | Green border on "Don't do it" / "Not me" | Fixed: danger border for those, neutral otherwise |
| 4 | "Is it really you, Sam?" unclear, holder page heading confusing | Fixed: "Ask Sam: are you contacting me right now?", "You asked Sam: is it really you?", plus "While you wait" advice |
| 5 | Nobody-answered route gave card advice for a family call | Fixed: separate route for Is it really you |
| 6 | Page silently stopped updating / ignored server errors | Fixed: stopped and trouble states |
| 7 | Jargon status lines with "·" | Fixed: plain sentences |
| 8 | Too many decisions on My people | Helper sections folded into "Helping someone else?" when the person only has trusted people |
| 9–10 | Tap targets under 56px, 18px text on her screens | Fixed across My people, ask, alerts |
| 11 | No confirmation after accepting or toggling the alert; ignored errors | Fixed |
| 12 | Alert setup: no try/catch, vague settings path | Fixed; iPhone and Android paths spelled out |
| 13–15 | Alarming "used link" text, swappable name labels, Accept didn't say it signs in | Fixed |

## Review after stage 3: security and privacy (23 Dec 2026, read-only subagent)

| # | Finding | What was done |
|---|---|---|
| 1 | The proxy let anything shaped like a queue delivery reach the consumer; the SDK trusts the pushed body, so a forged delivery could run jobs and spend queue calls | Exception removed: /api/jobs/* is 404 from outside again. Deliveries come through the `queue/v2beta` trigger, the same private way as the daily schedule |
| 2 | The consumer was never registered in vercel.json, so no delivery could arrive (the cause of the failed live hand-on) | Trigger added for topic `holdline-jobs`; live hand-on rerun |
| 3 | Stop alerts to contacts had no limit (payment checks are cheap) | At most 3 an hour per person |
| 4 | Knowing another phone's push endpoint was enough to move its alerts to your account | `savePushSub`: an endpoint owned by someone else moves only if the browser's keys match |
| 5 | Three payment reasons didn't show it was the person's own answer | Reworded to start "You said…" with the explanation after |
| 6 | Reminder rows were never deleted | Daily purge deletes them a day after sending, or 8 days after due |
| 7 | The offline store kept every old deploy's files | It now keeps only what the current /emergency names |
| 8 | Check-up list keyed by name; two "Mum"s collide | Keyed by the connection's ID |
| — | Lock-screen Stop alert said "HoldLine said Stop" (known stage 6.6 item) | Now "X would like you to look at something"; the kind and day show inside My people only, for helpers the older person chose; unit test scans every push body |

## Review after stage 6: someone aged 74 on a phone (24 Dec 2026, read-only subagent)

Checked code and live pages at 375×812, normal and 1.5× text. No sideways scroll; main buttons ≥ 48px (`btn-big` 56px); no "safe", "elderly", "victim", "vulnerable" or percentages.

| # | Finding | What was done |
|---|---|---|
| 1 | Bank script read "It would be by not sure" and "It was by cash, or a courier…"; card/code/screen-access without payment got the "about to pay" script | Each method has its own spoken words; "not sure" says nothing; a separate script for "no payment, but someone may get into my account" (unit tests) |
| 2 | Help now reopened an old list with no warning; "I've already paid" didn't carry "paid" | "Your list from {date}" with "Carry on with this" / "Something new has happened"; `/emergency?paid=1` (e2e updated) |
| 3 | "Who is calling the bank? The account holder" confused people using it for themselves | Shown only when a relative arrives from a case, worded "They are: it's their account" / "I am, with them on the call" |
| 4 | "Go to the job: change this password" went nowhere before the three questions | The password check now lives inside its job; the link is gone |
| 5 | Protect questions didn't move focus | Focus moves to each new question |
| 6 | Protect asked two things at once; "Pwned Passwords", "data breaches", 24px link | One flow; plain words ("lists of stolen passwords… never leaves this phone"); link ≥ 48px |
| 7 | "Someone is on the phone" option was below Cancel and did little visibly | Top of /pay as a big button; says "We'll show a calm screen first, so you can end the call" |
| 8 | Account times in UTC | Shown in the phone's own time |
| 9 | A guest could sign out with one tap and lose access | Guests get a warning and "Stay signed in"; the plain Sign out is hidden for guests |
| 10 | Too many choices on home; ".eml" jargon | Check, Paste, screenshot; the three situations under "Or tell us what's happening"; saved email behind "More ways to check" |
| 11 | 3-month reminder had no confirmation and sent people to My people | "Done. We'll remind you around {date}", with alert setup right there |
| 12 | "Tell someone you trust" shown twice | Shown once |
| 13 | /pay had no h1 | "Before you pay" h1 |
| 14 | "Checking…" not announced | role="status" line |
| 15 | "Change a password" job vague and second | Now "Check whether a password has leaked", with the check and steps, after the two-step jobs |

## Final review: security, privacy and someone aged 74 on a phone (24 Dec 2026, read-only subagent)

The reviewer read the code and fetched live pages (GET only) in English, Spanish and Hindi. 12 findings.

| # | Finding | What was done |
|---|---|---|
| 1 (high) | The AI calling a message a routine notice could clear warning signs code found, e.g. "Call 0800… immediately to restore access" → "no warning signs" | Clearing now needs a code-checked quote for the situation, and never happens when code found signs and the text has a phone number (unit test fails without the fix) |
| 2 (high) | Someone pretending to be family could send a "Set up HoldLine for someone" link; accepting connected them straight away, so they could answer "Is it really you?" | Every connection now waits for a code: the older person calls that relative on the number they already have and types the code on the relative's screen. Until then nothing is sent to them (integration test; live journey 3) |
| 3 | People who joined through an invite are guests, so they shared the strangers' AI limits; the global guest limit showed the "today's allowance" message | A guest account with a confirmed connection counts as signed in for the AI; the global guest limit gives the generic message, the allowance message only follows a real allowance limit |
| 4 | Before you pay questions in English on Spanish and Hindi pages; the string collector missed `legend()`/`big()` | Translated; the collector now reads those helpers, so the test catches them |
| 5 | A pressured person could be talked into cutting their people out quietly | The removed person is told, by name only ("… is no longer connected with you"); turning off the Stop alert has a second step with a warning; account deletion says "If someone asked you to delete your account, that's a warning sign" |
| 6 | Help now and Before you pay do nothing without JavaScript | A `<noscript>` box on both with the two urgent steps (bank number on the card; local emergency number) |
| 7 | The offline copy of Help now is always English (fetched without cookies) | Not fixed: listed in REVIEW.md. Fetching with cookies would let a signed-in page into the offline store |
| 8 | Deleting an account left the person's ID in others' cases and their share links working | Their links in other cases are turned off; their ID is replaced in story accounts, events, rehearsals, tasks and links, and cleared as main talker (integration test scans every text column) |
| 9 | With a screenshot, the "code finds the quote" check runs against the AI's own transcription | Kept, recorded in DECISIONS: a screenshot-only check is never "nothing found", and the page says the picture was read by AI |
| 10 | "Sign in" on an ask page forgets the page | Not fixed (low); listed in REVIEW.md |
| 11 | "They'll see this message" for a phone call; doubled page titles; 48px Protect share buttons | "your answers about the call"; titles fixed; buttons 56px |
| 12 | Protect, Account and Start are English only in Spanish/Hindi | They say so in the chosen language; listed in REVIEW.md |
