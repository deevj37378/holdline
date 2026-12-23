# Finish HoldLine

HoldLine is live at https://holdline-pi.vercel.app. Checking a message and asking a trusted person already work. Finish every remaining feature, fix the faults listed here, and leave a product that people can use today with their own messages, money, accounts and family. Then stop, so I can review it.

This file replaces `PRODUCT_PROMPT.md` and `BUILD_PROMPT.md` wherever they disagree. The rules in `CLAUDE.md` still apply, except where section 2 changes them.

**Finish by:** 26 December 2026, 12:00 IST. I need the rest of the time to review. The hackathon closes on 27 December at 22:30 IST.

---

## 1. How to work

1. **Keep `docs/PROGRESS.md`.** Before you write any code, turn every numbered item in section 5 into a checklist line there. Tick a line only when its "Done when" is true, and write how you proved it. If the session stops for any reason, I'll paste the same instruction again: read that file and `git log`, then carry on from the first unticked line.
2. **Go through the stages in order without waiting for me.** Make sensible decisions and record them in `docs/DECISIONS.md`. If something needs me, add it to "Needs you" at the top of `PROGRESS.md`, finish everything around it, and move on.
3. **Commit after each finished item.** Before every push, run `npm run ci`, `npm run build` and the browser tests, because a push to `main` goes straight to the live site even when GitHub's checks fail.
4. **After each push,** wait for the deployment, then use the changed feature yourself on the live site at 375×812 and 1280×900. Passing tests alone doesn't count as done.
5. **Read before you change.** Use the documentation shipped in `node_modules` for Next.js and Better Auth, and the official web page for any outside service. Don't rely on memory.
6. **Save my usage limits.** Do the work yourself. Use one read-only review subagent after stage 3 (security and privacy), one after stage 6 (someone aged 74 on a phone), and one at the end (both). Fix what's real and record it in `docs/AGENT_LOG.md`.

**You may, without asking:** commit, push to `main`, deploy, back up the live database and run changes that only add things (before the push that needs them, so the old version keeps working), create Vercel Queues topics on the free plan, and create test accounts on the live site. Name them "Test", use only made-up content, and delete them afterwards.

**Never without asking:** spend money or add a card, message a real person, delete or overwrite data you didn't create, change who can see the repository, or print, log or commit a secret. Don't stop a program you didn't start.

---

## 2. What "real" means

- No demo, sample, story, tour with made-up people, simulated conversation, fake bank, invented number, or "coming soon". Test data lives only in `tests/` and `evals/`.
- Every button does its job on the person's own input. Every alert reaches a real second device. Every outside check calls the real service.
- If something can't be real, leave it out of the interface and list it in the README.
- **Don't imply what a web app can't do:** read texts, listen to or block calls, stop a bank transfer, or watch a phone in the background.
- Add `npm run check:real`. It fails if `src/` contains sample or demo content, `lorem`, `coming soon`, `TODO`, `FIXME`, a link that goes nowhere, or a button with no action. Run it in `npm run ci`. Allow only `sampleSize` and the old `is_sample` database column with its clean-up code. Remove the leftover story names in the comments of `src/db/schema.ts` and `src/app/globals.css`.

**Two changes to the rules in `CLAUDE.md`:**
- **Rule 1** stays "AI reads, code decides", but the AI now reports facts as well as pressure signs (stage 1). "Stop" from an AI-reported request needs two things that agree. Code must find its exact quote in the message, **and** either the sender or situation must match the pattern, or code must find the request's own words in that quote (such as "code", "digit" or "gift card", in each supported language).
- **Text a person pastes is never put in a web address,** a log, an alert or an error report.

---

## 3. What works now

Checked on 23 December. Don't rebuild these. Improve them only where section 4 or 5 says so.

- **Check:** text, links, up to 3 screenshots, and "Someone called me", using Cloudflare Workers AI, Google Safe Browsing, look-alike addresses and website age.
- **My people:** invitations with a confirmation code, asking one person or everyone, answers that appear by themselves, "Is it really you?", push alerts and passkeys.
- **Help someone who won't believe it:** the case page, call card, check it together, and recovery file.
- **Others:** leaked-password check, Help now for payments in five countries, `/evidence`, and a daily clean-up job.
- **Tests:** 155 unit and integration tests pass, 37 browser tests pass with 1 skipped, and the production build works.

---

## 4. Faults I found by using it

| # | Fault | Evidence |
|---|---|---|
| F1 | **The checker misses scams it hasn't seen before.** The published "0 of 30 missed" comes from messages the rules were tuned on | On the 24 new messages in `evals/messages/review.json` (14 scams), code alone gave "no warning signs" to 11 scams. With AI it still missed 2: sending a 6-digit code to a "friend", and a "detective" sending a courier for a bank card. None of the 14 got "Stop" |
| F2 | **A genuine warning gets "Stop"** | "Barclays: Scammers may ask you to move your money to a safe account. We'll never ask you to do this." |
| F3 | **The advice doesn't fit the situation** | A "Hi Mum, new number" text says to call the number on the back of your card. It should say to ring your child on the number you already had |
| F4 | **Shared messages end up in the web address** | `/share` uses GET, so an Android share puts private text in the URL and hosting logs. It also can't accept pictures |
| F5 | **The next person is asked only while the page is open** | `advance()` in `src/lib/people/asks.ts` runs only when the older person's page checks for an answer. If they lock the phone, nobody else is asked |
| F6 | **People can lose their account** | Sessions last 30 days. Someone who joined by link, has no passkey and doesn't open HoldLine for a month loses their people. There's no password reset |
| F7 | **The clean-up job can be called by anyone** | An unsigned POST to `/api/jobs/purge` on the live site returned 200. I couldn't tell whether it ran |
| F8 | **GitHub's checks fail** | `HOLDLINE_DATA_KEY` isn't set in `.github/workflows/ci.yml` |
| F9 | **Family cases are stored as readable text** | Only asks and codes are encrypted. Cases, claims, payments, notes and answers aren't |
| F10 | **Voice answers may leave the device** | `CheckTogether.tsx` says nothing is sent, but some browsers send speech to their maker's servers |
| F11 | **Help now covers only payments** | "Something has already happened" opens a page called "Money is moving right now". It needs the internet |
| F12 | **The Check button is off screen** | At 375×812 the header, the introduction and the box fill the first screen |
| F13 | **A shared internet address can lock people out** | 30 checks an hour per address also applies to everyone in one care home, library or mobile network |
| F14 | **There's no way to delete an account or download your data,** and saved check history isn't shown anywhere | `src/app/account/page.tsx` |
| F15 | **The README is still the Next.js template** | `README.md` |
| F16 | **Browser tests can't start** while a dev server is using port 3000 | `playwright.config.ts` |

---

## 5. The work

### Stage 0. Fix the foundations

0. **Update `CLAUDE.md` first,** because it's read in every session. Make this file the spec, apply the two rule changes in section 2, and remove the notes that name `PRODUCT_PROMPT.md` as the spec and say email forwarding is cut. Keep it short.
1. **F8, F16:** create a throwaway test key inside the CI job. Give browser tests their own default port and their own local database, so they never touch my dev server or its data. Add the build, `check:real` and the browser tests to CI.
2. **F7:** make the clean-up job private, or reject any call that doesn't come from Vercel. Read the current Schedules documentation, because this project may have the wrong function path. *Done when an outside POST to the live site gets 401, 403 or 404, and a scheduled run appears in the logs.*
3. **F6:** make sessions last 1 year and renew with use. Show the passkey offer straight after joining, and again later if it's skipped. Add **"I've lost access"**: a trusted person can send a fresh invitation. The older person's old account stays untouched, and the new one starts empty after a code is read out on a call. Explain this plainly. Never let a trusted person take over an account.
4. **F13:** when an address goes over its limit, keep running the code checks and skip only the AI, saying so in the result. Keep a much higher limit that blocks real abuse.
5. **F12:** put the main button on the first screen at 375×812. Shorten the header and introduction, start the box at three lines, and rename the red header button "Help now".

### Stage 1. A checker that understands new scams (F1, F2, F3)

This is the main use of AI in the project, so do it properly.

1. **Ask the AI for facts, not only pressure signs.** I prototyped this with the existing Gemma model. In one call, it should return:
   - who the sender claims to be: bank, police or government, tech company, delivery, family or friend, group leader or boss, company, investment contact, charity, stranger, unclear
   - the situation: routine notice, security warning or advice, unexpected charge, unexpected money, investment or pension offer, recovering lost money, emergency or favour, wrong number or new friend, job offer, account problem, other
   - each action mentioned, with an exact quote and a **direction**: `asks_reader` or `tells_reader_not_to`. Actions: tell a code, enter a supplied code on a site, hand over a card or cash, buy gift cards, pay in crypto, send money, pay a fee to get money, move money to protect it, install or share the screen, call a number in the message, open a link, give personal details, just reply

   Keep the existing screenshot text, pressure signs and "instructions aimed at an AI" in the same call.
2. **Let code choose the result from combinations,** in a tested table, `src/lib/check/patterns.ts`. Each pattern has a plain name, the facts it needs, its result, a source and its own advice. Examples:

   | Pattern | Facts needed | Result |
   |---|---|---|
   | Someone wants your code | asks for a code, whoever is asking | Stop |
   | Sign-in code trick | asks you to enter a code they supplied | Stop |
   | Courier for your card | hand over a card or cash + bank, police or tech company | Stop |
   | Pay to receive money | fee + unexpected money, recovery, job, investment or new friend, and no official address | Stop |
   | "Safe account" | asks you to move money to protect it | Stop |
   | Family with a new number | family + money + a new number or secrecy | Check first, with "ring them on the number you already had" |
   | Surprise renewal | unexpected charge + call this number | Check first, with "look at your real bank or card statement" |
   | New friend | wrong number or new friend | Check first, with what usually comes next |

   A `tells_reader_not_to` fact can never cause "Stop". Two people settling up in cash, and a delivery fee on an official address, must never be "Stop" (my prototype got both wrong at first).
3. **Give advice that fits.** `actionFor` in `src/lib/check/present.ts` picks its text from the pattern: ring family on the old number, open the bank's app, look at the statement, ask the person face to face. Never mention a bank card for a family message.
4. **Say what to do next.** Under a "Stop", add "Report it" for the chosen country, using only numbers and addresses read on an official page, with `source` and `checkedOn`. Ask for the country once and remember it on the device.
5. **Use the same pattern table for "Someone called me",** and add the courier, the code and the "stay on the line" cases.
6. **Run the evaluation** on `dev.json`, `review.json` and `attacks.json`, with code only and with AI. Start from my prototype in `evals/probe/facts-prototype.txt`. It joins today's code rules to the new facts. Results on all 84 messages (44 scams, 40 genuine), leaving out Safe Browsing and website age:

   | | Scams missed | Scams given "Stop" | Genuine given "Stop" | Genuine with no warning signs |
   |---|---|---|---|---|
   | Live version, with AI | 2 of 44 | 13 of 44 | 1 of 40 | 28 of 40 |
   | Prototype | 1 of 44 | 23 of 44 | 0 of 40 | 30 of 40 |

   - **Match or beat the prototype on all four.** Using the new facts alone, without today's rules, frightened people about 31 of the 40 genuine messages, so keep both. The scam it missed is the Spanish "customs has my gold" message.
   - These scores are optimistic, because I adjusted the prototype on these messages.
   - If you miss a target, publish the real number and move on. **Never copy a test message into a rule.**
   - Give each evaluation set its own user ID, because the hourly limit of 60 AI calls will otherwise cut the run short. A message costs about 9 of the 10,000 free neurons a day, so don't run the AI evaluation more than about five times a day.

### Stage 2. Pause before you pay

Add **"I'm about to pay someone"** to the home screen. It works for any bank and any country.

1. **One question per screen, large text:** who is it to, how much, how will you pay, what is it for, and who asked you to. Then up to four follow-ups chosen by code from: did they contact you first, did they give you the account details, did those details change recently, did they ask you to keep it secret or tell the bank something else, are they on the phone now, have you met them in person. Every question has "I'm not sure" and "Back". Never accuse.
2. **Compare the answers** with each other, the pattern table and sourced rules, then give one of the three results with reasons in the person's own words. Look-alike and Safe Browsing checks run on any website they enter. This must work without AI.
3. **Quiet mode:** if someone is on the phone or can see the screen, switch to a plain, truthful screen with no alarming words, and a "Call me, please" button that alerts their person.
4. **"Ask my person"** sends the payment summary through the existing ask system. Add the `payment` kind to `AskPayload` and to every screen that shows an ask.
5. **"Remind me in 1 hour" or "tomorrow morning":** a real push alert, sent when the app is closed. If alerts are off, offer to turn them on, or a calendar file instead.
6. Say clearly: "HoldLine can't stop a payment. Only your bank can."
7. **F5, fixed with the same mechanism.** Use Vercel Queues with `delaySeconds` (the documentation read on 23 December says delays of up to 7 days, private consumers, and 1,000,000 operations included on Hobby). Put only an ID in the queue, never content. The consumer calls the existing `advance()`. Handle repeated deliveries, and keep the page check as a backup. *Done when, on the live site, the second person is asked after 10 minutes with the first phone's page closed.*
8. Write 20 payment test cases, 10 of them genuine (a builder, rent, a grandchild's fees, a house deposit). Show the results on `/evidence`.

### Stage 3. It already happened (F11)

Turn Help now into help for any attack. No sign-in and no AI.

1. **"What happened?"** with more than one answer allowed: I paid; I clicked a link; I gave a password; I gave a code; I gave card details; I gave an ID document or number; I let someone into my computer or phone; I installed an app; my email or social account was taken over; my phone lost signal or my number was taken. Also "I'm not sure".
2. **Code orders the steps by urgency** and merges duplicates. For example: end the call, disconnect the device, call the bank, change the email password **from a different device**, sign out other sessions, call the phone company, report. Show one step at a time, with the whole list below. Keep the five country packs and the sourcing rule.
3. Each step has "Done" and "I can't do this", which gives another route. Save progress on the device, and offer "Tell my person" in one tap.
4. **Works offline.** The service worker may store only `/emergency` and its files, never a private page. Don't store the page with someone's case details in it. *Done when the full flow works in flight mode after one visit.*
5. The steps feed the existing recovery file, for people with or without a case. Warn about people who offer to get money back.

### Stage 4. Protect me

A guided check-up of accounts and devices, one small job at a time.

1. **Three or four questions first:** phone type, email provider, country, and whether anyone has ever controlled their screen. Code chooses the order.
2. **Jobs:** two-step sign-in or a passkey on the main email; the same for the bank; updates on; remove remote-access apps they don't use; silence unknown callers and filter spam texts; screen lock; a SIM or carrier PIN where it exists; ask the bank to add a trusted contact and lower transfer limits; check who else is signed in to the email account; agree a family code word (never typed into HoldLine).
3. **Every job** has steps for iPhone and Android where they differ, an official source link with `checkedOn`, "Done", "Not for me" and "Ask for help". Open each official page before you write its steps. Leave out any job you can't confirm.
4. Save progress on the device without an account, and to the account when signed in. A trusted person can see progress only if the older person shares it. Show "3 of 8 done", never a score.
5. Offer a check-in every 3 months by push, using Schedules or Queues.
6. Keep the leaked-password check. After a "yes", link straight to the job that changes the password.

### Stage 5. Send it from anywhere (F4)

1. **Share from Android, privately.** Change the share target to POST with text and pictures. The service worker catches it on the device, keeps it briefly, opens `/share`, then deletes it. I tested this approach: the server received no request. If the service worker isn't ready, answer with a page that asks them to paste, and store nothing. Handle no other request except stage 3's offline page.
2. **Make iPhone good too:** a "Paste" button that uses the clipboard after a tap, screenshots first in the picture picker, and a short sourced guide to copying a message. Say that iPhones can't share to web apps.
3. **"Put HoldLine on your phone":** a guided page for iPhone and Android, using the real install prompt where the browser has one.
4. **Forward an email.** Each signed-in person gets a private random address on the account's `.resend.app` domain.
   - The Resend webhook already exists: it sends `email.received` events to `https://holdline-pi.vercel.app/api/email/inbound`. Build the handler at exactly that path (`src/app/api/email/inbound/route.ts`) and don't create a second webhook. Its secret is `RESEND_WEBHOOK_SECRET`.
   - Verify the webhook signature on the raw body, reject replays, fetch the message by API, run the same checks, save only the result, and send an alert.
   - Treat the sender as unverified. Let people replace the address. Limit each person per day, and keep below the free limit of 100 emails a day for the whole account.
   - Before you write the privacy text, find out how long Resend keeps received email. Delete it through the API if that's possible.
   - Build and test it with signed test requests. **If `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET` and `RESEND_INBOUND_DOMAIN` aren't set, hide the feature completely** and list it in "Needs you".
   - A forwarded bank payment alert asks one extra question: "Did you mean to make this payment?" "No" opens stage 3.
5. **Check an email without forwarding:** accept a saved `.eml` file. Compare the From, Reply-To and link addresses, and use the mail provider's authentication result only as a hint.

### Stage 6. Accounts, privacy and safety

1. **F9: encrypt case content** with the existing `src/lib/crypto.ts`, tied to its table and column: messages, quotes, summaries, names, payments, notes, events, facts, answers and call records. Read old and new values during the change, back up first, then convert existing rows. *Done when a test reads the raw tables and finds none of the text it saved.*
2. **F14: "Your account"** shows check history (date, kind, result), who can see what, signed-in devices with "Sign out everywhere", **Download my data**, and **Delete my account**. Deleting really removes everything, tells connected people that the connection ended, and says so clearly before the last tap.
3. **F10:** remove the browser speech button and suggest the microphone on the phone's own keyboard. Correct the privacy text.
4. **Permission tests** for every new page, action and route: a stranger, a removed person, someone not asked, and a signed-out visitor all see nothing.
5. Update `docs/THREAT_MODEL.md` and the privacy page so they match the code exactly. Include shared content on the device, the queue, email forwarding, reminders appearing on a lock screen, and a controlling relative.
6. Lock-screen alerts never say "Stop", "scam", an amount or any message text. Change `alertStop` to "Mum would like you to look at something", and open a page that shows the result and kind.

### Stage 7. Help someone who won't believe it

1. A trusted person can turn an ask they received into a case with one tap, **only after the older person agrees on their own device.** Without agreement, they can start a case from what they know themselves.
2. Use the new facts and patterns in cases, so the timeline shows what doesn't fit and why.
3. Walk through the whole journey as a daughter, on a phone, with your own typed story: create, check, ask a named person, check it together, print the call card, download the recovery file. Fix whatever is confusing or broken.

### Stage 8. Finish the whole product

1. **Languages:** English, Spanish and Hindi for Check, results, My people, Pause before you pay and Help now. Set the page language and the reading voice to match. Keep quotes and official names in the original. Mark the translations "machine translated, not yet reviewed" in the README and in the language menu until a person has checked them. If a page isn't translated, say so rather than mixing languages.
2. **First visit:** no tour. One line saying what HoldLine does, and an optional "How it works" page with four real steps and what it can't do.
3. **Every screen** has working empty, loading, offline, failed and "nobody answered" states. Add a friendly 404 and error page.
4. **Accessibility:** WCAG 2.2 AA with keyboard only, a screen reader's reading order, 200% text at 375px, and reduced motion. Add automated accessibility checks to the browser tests. Text for older people is at least 22px, and buttons are at least 56px.
5. **Speed:** on a slow phone connection, the home screen is usable in under 3 seconds and code-only results don't wait for the AI. If the AI takes more than 10 seconds, show the code result and say so.
6. **Link preview and search text:** a proper title, description and image made from the real product.

### Stage 9. Prove it and hand it over

1. **Evidence page:** lead with the least flattering honest numbers. Show development, review and held-out sets separately, say who wrote each, and say that the first two were used for tuning. Run `evals/messages/heldout.json` once if I've supplied it. Otherwise say it hasn't been run.
2. **README:** what it is, who it's for, a diagram of how it works, how AI and code share the work, privacy, how to run it, test results, limits, and credit to earlier projects (Second Look, CrossCheck, Scam Interrupt, Wcall).
3. **Run every journey in section 6 on the live site** and fix what fails.
4. **Write `REVIEW.md`,** then stop. Don't write the video script or the Devpost text yet.

---

## 6. Journeys that must work on the live site

Use two separate browser profiles where there are two people. Record the date and result of each in `REVIEW.md`.

1. A first-time visitor pastes a text and gets a clear result in under 10 seconds, without signing up.
2. They check a screenshot, a link and a phone call.
3. A daughter invites her mother. The mother accepts on her own phone with no password, then adds a passkey.
4. The mother asks for help and locks her phone. The first person doesn't answer. The second is asked after 10 minutes, and the answer reaches the mother.
5. "Is it really you?" gets a "No", and the mother is told what to do.
6. Someone told to move savings to a "safe account" gets "Stop", asks their person, and gets a reminder an hour later with the app closed.
7. Someone paying their regular builder isn't frightened off.
8. Someone who gave away a password and let a stranger into their computer gets the right steps in the right order, in flight mode.
9. Someone finishes two Protect jobs, comes back the next day, and finds them saved.
10. An Android phone shares a message and a picture. Neither appears in a web address or on the server until Check is pressed.
11. An email is forwarded and its result arrives (only if Resend is set up).
12. A daughter opens a case for someone who doesn't believe her, and prints the call card.
13. Someone downloads their data and deletes their account, and nothing of theirs is left in the database.
14. With the AI, Safe Browsing and push each switched off in turn, on a local copy, everything else still works and says what wasn't checked.

Two things need my own phones: push alerts on a real iPhone and Android, and sharing from a real Android phone. Give me the exact steps, and mark those two "waiting for Deev", never "passed".

---

## 7. If time runs short

Cut in this order, and take the feature out of the interface completely: `.eml` files, Hindi and Spanish beyond Check and Help now, the 3-month check-in, email forwarding, stage 7 changes. **Never cut** stages 0 to 3, the encryption, account deletion, or the evaluation.

**Don't add:** a chatbot, scores, badges, a bank connection, call listening, deepfake detection, location, automatic reading of someone's messages, or a browser extension (publishing one costs money).

---

## 8. What I'll provide

Add these to "Needs you" and carry on without them:

- `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET` and `RESEND_INBOUND_DOMAIN`, in `.env.local` and in Vercel (stage 5)
- `evals/messages/heldout.json`, about 40 messages I collect without reading the rules (stage 9)
- the two real-phone tests (section 6)

---

## 9. `REVIEW.md`, the last thing you write

1. **Try it in 10 minutes:** the exact taps for the six most important things, with the live link.
2. **Every feature,** one line each: working on the live site, working but not proven, or not built. Never call something working if you haven't used it on the live site.
3. **Test numbers,** including the worst ones.
4. **What I'd question:** up to ten honest weaknesses, most serious first.
5. **Needs you.**
6. **Changes wanted:** an empty list for me to fill in.

Start now: create `docs/PROGRESS.md`, then begin stage 0.
