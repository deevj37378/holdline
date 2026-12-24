# HoldLine: review

Live: **https://holdline-pi.vercel.app** · Repository: github.com/deevj37378/holdline · Written 24 December 2026.

Everything below was checked on the live site unless it says otherwise. "Working on the live site" means I used it there. "Working but not proven" means tests pass but I haven't used it live. Test accounts were all named "Test", used made-up content, and were deleted afterwards.

## 1. Try it in 10 minutes

Use a phone if you can. A second phone, or a private window, plays the other person.

1. **Check a message (1 minute).** Open the site. Paste: `Test Bank fraud team: move your savings to a safe account today. Don't tell the branch.` Tap **Check**. You get **Stop** with the exact words quoted, and what to do instead. Then try `Hi, are we still on for lunch on Friday?`. With the AI working you get **We found no warning signs. That doesn't mean it's genuine.** If the AI is busy or out of its free allowance, you get **We couldn't finish this check** instead, with what was and wasn't checked and a **Try again** button: never "no warning signs" from code alone.
2. **A phone call (1 minute).** On the home page tap **Someone called me**, then **My bank**. Tick **A code sent to my phone, a PIN or a password** and tap **Next**. Answer **Yes**, **No**, **They called me**. You get Stop, with the reason in plain words.
3. **Before you pay (2 minutes).** Tap **Help now**, or go to `/pay` from the home page link. Answer: **A company, shop, landlord or tradesperson** → **No** (no one on the phone) → type `£2,400` → **A bank transfer** → **A bill, an invoice or work done** → **Nobody. It was my own idea** → **No website** → the follow-ups as for a builder you know. Nothing frightening comes up. Go back and choose **Another account of my own** and **To keep my money safe**, and it says Stop. Or answer **Yes** to "Did they tell you what to say if your bank asks about it…?": that's Stop on its own, with the FTC's words.
4. **Connect two people (3 minutes).**
   - On phone A tap **My people** → **Add someone I trust** → fill in both names → **Make the link** → send it to phone B (WhatsApp or text).
   - On phone B open the link and tap **Accept**. A 6-digit code appears.
   - Phone A types that code ("call them and ask for it").
   - Now on phone A, a check result shows **Ask {name}**. Phone B sees it and answers. The answer appears on phone A.
5. **Is it really you? (1 minute).** On phone A, in **My people**, tap **Ask {name}: are you contacting me right now?** On phone B tap **No, it isn't me**. Phone A is told to hang up or stop replying and to call them on the number it already has.
6. **Something already happened, offline (2 minutes).**
   - Tap **Help now** once while online, then turn on flight mode and reload.
   - Tick **I gave a password** and **I let someone into my computer or phone**, tap **Show me what to do**, then choose your country.
   - The steps come one at a time, most urgent first, and work offline. **Show my record** gives a list for the bank and the police.

7. **Forward an email (2 minutes).** On the home page tap **Forward an email to HoldLine**, then **Continue without an account**. Copy the address and forward any email to it from your mail app. Reload after about 30 seconds: the result is there, and a bank payment alert also asks "Did you mean to make this payment?" ("No" opens Help now).

Also worth a look: **/evidence** (how well the checker does, worst numbers first), **/privacy**, **/install** on a computer (a QR code to open it on your phone), and the language menu at the bottom of any page.

## 2. Every feature

**Working on the live site**

- Check a pasted message or link: three results, exact quotes, sourced reasons, plain next step. When part of the check didn't run and code found nothing: "We couldn't finish this check", with Try again and Ask someone you trust (live 24 Dec).
- Code-only rules (no AI needed) for paying to get a job or unlock tasks, a delivery fee through a link that isn't the firm's site, money for an affectionate stranger who hasn't met you, and being told what to say to your bank. Royal Mail, Parcelforce, DHL, FedEx, UPS, DPD, Blue Dart and Canada Post are on the official list.
- Forward an email: private replaceable address, result on `/email`, payment-alert question (live 24 Dec: a made-up forwarded email got Stop in 28 seconds).
- Look-alike web addresses, including a name disguised inside other words (`paypa1-account-verify.com` → Stop). Website age (RDAP) and Google Safe Browsing (hashed). Links are never opened.
- Instructions aimed at the AI are treated as a warning sign. 0 of 17 disguise attacks changed the result.
- "Someone called me": five questions, then a result. No AI.
- Before you pay: one question per screen, three results, quiet mode when someone is on the phone, "HoldLine can't stop a payment". "Keep it secret" and "tell your bank something untrue" are separate questions; the second is Stop.
- Asking a trusted person, and their answer reaching the older person:
  - live 24 Dec;
  - the hand-on to the second person after 10 minutes with the older person's app closed: live 23 Dec at 10 minutes 6 seconds, 24 Dec at about 10.1 minutes, and on the last run (24 Dec, 13:01 UTC) about 13–14 minutes.
- "Is it really you?", including a "No" with what to do (live 24 Dec).
- Inviting: an older person adds someone, or a relative sends a "set up HoldLine" link. Both now need a 6-digit code read out on a call the right person makes. No password. Passkey offered after joining (passkey made live with a virtual authenticator, 24 Dec).
- Help now: what happened, steps in order, the country's official contacts, bank call script, record. Works offline after one visit (live, flight mode, 375 and 1280).
- Protect: three questions, then jobs one at a time; "2 of … done" kept on the phone the next day (live 24 Dec). The leaked-password check inside its job.
- Cases for a relative helping someone who won't believe it:
  - the older person's consent before what they sent is kept;
  - "What doesn't fit, and why";
  - asking named people through a link;
  - checking it together;
  - call card and recovery file (live, 24 Dec).
- Your account: download my data, delete my account. After deletion no column in any table holds the person's ID (live, 24 Dec, after a fix).
- Spanish and Hindi (machine translated, marked as such) on Check, results, My people, Before you pay and Help now. Page language and reading voice follow the choice.
- Works before JavaScript loads (Check), on slow 3G (usable in 1.1 s cold), at 200% text, with keyboard only. axe finds no WCAG 2.2 A/AA issues on 13 pages.
- Link previews: a real Stop result; personal links get a plain preview.
- When the AI's free allowance runs out, the site says so and carries on with code only (live 24 Dec, sadly by accident: see section 4).

**Working but not proven on the live site**

- Push alerts on a real phone: to trusted people, the Stop alert, "Call me, please", reminders and the 3-month check-up. Test browsers can't subscribe to push, so these are "waiting for Deev" (section 5).
- "Remind me in 1 hour" arriving with the app closed. The queue it uses is proven live by the hand-on. In a browser without push it offers a calendar file instead, as designed (seen live).
- Android share target (a message or picture shared to HoldLine never reaches the server until Check is pressed): e2e tests pass in Chrome; "waiting for Deev" on a real Android phone.
- Checking a screenshot: the image AI was out of allowance on 24 Dec. The e2e test proves an unreadable picture says so. **Journey 2's picture part is re-run after 00:00 UTC; see section 3.**
- The 3-month Protect check-up (daily schedule; integration test).
- Signed-in history and "Tell {name} when a check says Stop" (integration tests; the alert is push).

**Not built**

- Nothing from the spec's feature list is left unbuilt. Cut or limited: emergency packs for five countries only, and Spanish and Hindi not on every page (see section 4).

## 3. Test numbers

**Code** (24 Dec): `npm run ci` 298 passed. `npm run e2e` 86 passed, 8 skipped (phone-only or desktop-only).

**Evaluation**, worst first. Code-only numbers are from 24 Dec after this round's changes. Code-and-AI numbers are from earlier on 24 Dec, with the live 10-second limit, before "We couldn't finish" existed; AI runs are paused until 3 January so visitors keep the free allowance.

- Without the AI, code couldn't decide on **9 of 14** scams in the review set. They get "We couldn't finish this check": not missed, but not warned either. **34 of 40** genuine messages get that too.
- Code alone gives Stop to **17 of 44** scams (13 before the new rules); genuine messages given a warning stayed at 6 of 40, none Stop.
- The AI didn't answer within 10 seconds for **13 of 44** messages. Those got the code-only answer.
- Only **20 of 44** scams got Stop. The rest got Check first; none were missed with the AI.
- **11 of 40** genuine messages got Check first. 0 of 40 got Stop.
- 0 of 17 disguise attacks changed the result.
- Before you pay: 22 of 22 builder-written situations as expected (0 of 11 genuine given Stop).
- **Held-out set: not supplied, not run.** Every set above was written for testing (by an AI subagent, an AI reviewer and the builder) and used to adjust the checker, so these numbers are optimistic.

**Section 6 journeys on the live site** (24 December 2026, phone size 375×812 unless both sizes are given):

| # | Journey | Result |
|---|---|---|
| 1 | First visit, paste a text, result in under 10 s, no sign-up | Passed at 375 and 1280: "Check another way first" in 0.8 s, not signed in. (The AI was out of allowance, so this was the code answer.) |
| 2 | A screenshot, a link and a phone call | Link → Stop (look-alike of PayPal named), call → Stop, at both sizes. Picture: **see note below** |
| 3 | A daughter invites her mother; the mother accepts with no password, then adds a passkey | Passed (24 Dec, 13:00 UTC): no password fields; she couldn't ask her daughter until she typed the 6-digit code from her daughter's screen; a passkey was made (one passkey row in the database). A bug found on the way and fixed: the "Done" message after making a passkey vanished at once, so nobody saw it had worked. |
| 4 | The mother asks and locks her phone; the first person doesn't answer; the second is asked after 10 minutes; the answer reaches her | Passed, but **slower than promised**: with the mother's pages closed and Test A not answering, Test B wasn't asked before 10 minutes, and was first seen asked about 13–14 minutes after the ask (the script looks once a minute). Earlier runs on 23 and 24 Dec measured 10.1 minutes. Test B answered "I'll call you" and the mother saw it. |
| 5 | "Is it really you?" gets a "No"; the mother is told what to do | Passed: she saw "Test A says it isn't them." and "Hang up or stop replying now. Don't send money, codes or details. Then call them on the number you already have." |
| 6 | "Safe account" → Stop, asks her person, a reminder an hour later with the app closed | Partly passed: the safe-account message got Stop in 0.8 s and she asked Test A; the payment got Stop. The hour-later reminder is **waiting for Deev**: test browsers can't subscribe to push, so the site offered a calendar file instead, as designed. |
| 7 | Paying the regular builder isn't frightened off | Passed at 375 and 1280: "We found no warning signs", the word "scam" doesn't appear |
| 8 | Gave a password and let a stranger in: right steps, right order, in flight mode | Passed at 375 and 1280, offline: end the call → call your bank → remove the app → change email password from a different device → other passwords → keep evidence → report → recovery-scam warning |
| 9 | Two Protect jobs, back the next day, still saved | Passed at 375 and 1280 |
| 10 | Android shares a message and a picture; nothing reaches a web address or the server until Check | **Waiting for Deev** (e2e in Chrome passes: the service worker answers the share, the server never sees it) |
| 11 | An email is forwarded and its result arrives | Passed at 375: a made-up forwarded bank alert (sent from Deev's Gmail to a Test account's address) got Stop 28 s later. "Did you mean to make this payment?" appeared; "No" opened Help now. None of the email's words were on the page. Test account deleted. |
| 12 | A daughter opens a case for someone who doesn't believe her, and prints the call card | Passed at 375 in 31 s: connected, a check said Stop, she asked her daughter, nothing was copied into a case until she agreed, the case showed "What doesn't fit", the named person answered through their link, they checked it together, and the call card and recovery file showed with no sideways scrolling. Both Test accounts deleted. |
| 13 | Download data, delete the account, nothing left in the database | Passed: download returned 14 sections; after deletion no column in any table held her ID (checked with a query against the live database). |
| 14 | AI, Safe Browsing and push each switched off on a local copy | Passed. With each off: the message still got Stop, the call Stop, Help now its first step, an ask was answered, and the check list said what wasn't checked ("We didn't check this today."). With push off the alerts box says "Alerts aren't set up on HoldLine's side yet" (fixed: it used to blame the phone). |

Note on journey 2's picture: on 24 Dec the image AI was out of its free allowance all day (my evaluation runs used it up that morning). So the live site answered the picture with "We couldn't finish this check" and "We couldn't read your picture. Please type or paste the words from it". That's the designed fallback, but **reading a picture hasn't been shown working on the live site**. It can be run again after the allowance resets at 00:00 UTC (05:30 IST): `node tests/live/journeys-one.mjs`.

## 4. What I'd question

1. **The AI is free, slow and runs out.** It's only Cloudflare Workers AI on its free daily allowance.
   - 13 of 44 test messages took over 10 seconds.
   - On 24 Dec my two evaluation runs used up the whole day's allowance, and the live site was code-only until midnight UTC. AI evaluations are now blocked until 3 January.
   - Without the AI, code can't decide on most new kinds of scam (9 of 14) or most genuine messages (34 of 40): people get "We couldn't finish this check". That's honest, but it's not much help. A private paid model, such as Claude with a spend cap, would fix speed and capacity, but it costs money, so I haven't added one.
2. **No honest held-out number.** Every message set was written for testing and used for tuning.
3. **Push has never reached a real phone.** Hand-on, Stop alerts, reminders and the check-up all depend on it. The server side is proven; delivery isn't.
4. **Stop is cautious.** About half of scams get "Check first" rather than "Stop" (code alone: 17 of 44 Stop). That's safer than false alarms, but a pressured person may read Check first as permission.
5. **The guest account lives on one phone.** Most older people will join through a link and never make a passkey or add an email. A lost phone means starting again with help ("lost access" link).
6. **The translations are machine made and unreviewed.** Protect, Account and Start are English only, though they say so. The offline copy of Help now is always English.
7. **Five countries.** Emergency packs cover the UK, US, Australia, India and Singapore. India's emergency number isn't shown, because no official page confirming it was found.
8. **A screenshot's words come from the AI.** With only a picture, quotes are checked against the AI's reading of it. This is a recorded exception; such checks are never "no warning signs".
9. **Vercel Queues is a beta.** The 10-minute hand-on depends on it, and on the last live run it took about 13–14 minutes instead of 10.
10. **Small gaps.** "Sign in" on an ask page forgets where you were. Abuse limits are per internet connection, so a care home's shared Wi-Fi could hit them (it then skips only the AI, with a plain reason).

## 5. Needs you

- **Journey 2's picture**, after 00:00 UTC: run `node tests/live/journeys-one.mjs`, or upload a screenshot of a scam text on the live site, and check it's read.
- **The proof email** for journey 11 is in your Gmail Sent folder ("Fwd: Test Bank payment alert", made-up content, to a Test address since deleted). Resend's free plan only sends to your own inbox, so I sent it from Gmail. Delete it if you like.
- **`evals/messages/heldout.json`:** about 40 messages you collect without reading the rules. I'll run it once and publish the result as it comes.
- **A person to review the Spanish and Hindi**, so the "machine translated" label can come off.
- **Real-phone tests.** Please mark the results "passed" yourself; I've marked them "waiting for Deev".
  - **iPhone push.**
    1. In Safari open the live site.
    2. Tap Share → **Add to Home Screen**, then open HoldLine from the new icon.
    3. Go to **My people** and connect with a second phone (section 1, step 4).
    4. On the iPhone, tap **Turn on alerts** and allow.
    5. From the other phone, send a check to the iPhone's person.
    6. Lock the iPhone. An alert saying "{name} would like your help" should arrive within a minute, and it must not show the message. When the iPhone answers, the other phone gets "{name} answered".
  - **Android push.** The same in Chrome. Then:
    1. On the older person's phone, run a payment check and tap **Remind me in 1 hour**.
    2. Close the app.
    3. Check that the reminder arrives about an hour later, saying only "Your reminder: have another look before you pay."
  - **Android share.**
    1. Install HoldLine from Chrome (menu → **Install app**).
    2. In Messages, long-press a text → **Share** → **HoldLine**. The text should appear in the box without the address bar changing; nothing is sent until you tap **Check**.
    3. Repeat with a screenshot from Photos → **Share** → **HoldLine**.

## 6. Changes wanted

- 
