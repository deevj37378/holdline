# Progress against FINAL_PROMPT.md

Tick a line only when its "Done when" is true, with how it was proved. On restart: read this file and `git log`, then carry on from the first unticked line.

## Needs you
- `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `RESEND_INBOUND_DOMAIN` in `.env.local` and Vercel (stage 5.4). Until then email forwarding is hidden.
- `evals/messages/heldout.json` (stage 9.1).
- Real-phone tests: push alerts on a real iPhone and Android; sharing from a real Android phone (steps in REVIEW.md).

## Stage 0. Foundations
- [ ] 0.0 CLAUDE.md points at FINAL_PROMPT.md, with the two rule changes
- [ ] 0.1 F8/F16: CI test key, browser tests on their own port and database, build + check:real + browser tests in CI
- [ ] 0.2 F7: purge job unreachable from outside (401/403/404) and a scheduled run in the logs
- [ ] 0.3 F6: 1-year sessions renewed with use; passkey offer after joining and later; "I've lost access" via a fresh invitation
- [ ] 0.4 F13: over the address limit, code checks still run and only the AI is skipped, with a message; a much higher abuse limit
- [ ] 0.5 F12: Check button on the first screen at 375×812; shorter header and intro; 3-line box; header button "Help now"
- [ ] 0.6 Section 2: `npm run check:real` in CI; leftover story names removed from schema.ts and globals.css

## Stage 1. A checker that understands new scams
- [ ] 1.1 AI returns sender, situation, actions with quote and direction, plus existing fields, in one call
- [ ] 1.2 `src/lib/check/patterns.ts` tested pattern table; `tells_reader_not_to` never causes Stop
- [ ] 1.3 Advice fits the pattern (`actionFor`)
- [ ] 1.4 "Report it" under Stop for the chosen country, sourced, country remembered on the device
- [ ] 1.5 "Someone called me" uses the pattern table, with courier, code and "stay on the line"
- [ ] 1.6 Evaluation on dev, review and attacks, code only and with AI; compared with the prototype and published

## Stage 2. Pause before you pay
- [ ] 2.1 One question per screen, follow-ups chosen by code, "I'm not sure" and "Back" everywhere
- [ ] 2.2 Answers compared by code; three results; look-alike and Safe Browsing on any website; works without AI
- [ ] 2.3 Quiet mode with "Call me, please"
- [ ] 2.4 "Ask my person" with the `payment` kind on every ask screen
- [ ] 2.5 "Remind me in 1 hour / tomorrow morning" as a real push with the app closed; calendar file fallback
- [ ] 2.6 "HoldLine can't stop a payment. Only your bank can."
- [ ] 2.7 F5: Vercel Queues delay calls `advance()`; second person asked after 10 minutes with the page closed, on the live site
- [ ] 2.8 20 payment test cases (10 genuine) on /evidence

## Stage 3. It already happened
- [ ] 3.1 "What happened?" with multiple answers and "I'm not sure"
- [ ] 3.2 Steps ordered by urgency, merged, one at a time with the full list; country packs kept
- [ ] 3.3 "Done" and "I can't do this" per step; progress saved on the device; "Tell my person"
- [ ] 3.4 Works offline after one visit (service worker stores only /emergency and its files)
- [ ] 3.5 Steps feed the recovery file; warning about recovery scams

## Stage 4. Protect me
- [ ] 4.1 Questions first; code chooses order
- [ ] 4.2 Jobs listed in the spec, only those confirmed on an official page
- [ ] 4.3 Steps per phone, source + checkedOn, Done / Not for me / Ask for help
- [ ] 4.4 Progress on the device and the account; shared only if the older person chooses; "3 of 8 done"
- [ ] 4.5 3-month check-in by push
- [ ] 4.6 Leaked-password "yes" links to the password job

## Stage 5. Send it from anywhere
- [ ] 5.1 Android share target is POST, caught by the service worker; nothing reaches the server
- [ ] 5.2 iPhone: Paste button, screenshots first, sourced copying guide
- [ ] 5.3 "Put HoldLine on your phone" page with the real install prompt
- [ ] 5.4 Email forwarding (hidden unless Resend keys are set)
- [ ] 5.5 `.eml` file check

## Stage 6. Accounts, privacy and safety
- [ ] 6.1 F9: case content encrypted; existing rows converted; raw-table test
- [ ] 6.2 F14: Your account: history, who sees what, devices + sign out everywhere, download, delete
- [ ] 6.3 F10: browser speech button removed; privacy text corrected
- [ ] 6.4 Permission tests for every new page, action and route
- [ ] 6.5 THREAT_MODEL.md and privacy page match the code
- [ ] 6.6 Lock-screen alerts never say Stop, scam, an amount or message text

## Stage 7. Help someone who won't believe it
- [ ] 7.1 Ask → case only after the older person agrees on their device
- [ ] 7.2 Facts and patterns in cases
- [ ] 7.3 Whole daughter journey walked on a phone and fixed

## Stage 8. Finish the whole product
- [ ] 8.1 English, Spanish, Hindi for Check, results, My people, Pause before you pay, Help now (marked machine translated)
- [ ] 8.2 One-line first visit; "How it works" page
- [ ] 8.3 Empty, loading, offline, failed, nobody-answered states; 404 and error page
- [ ] 8.4 Accessibility: keyboard, reading order, 200% at 375px, reduced motion, automated checks; 22px / 56px
- [ ] 8.5 Speed: home usable < 3 s on slow 3G; code result doesn't wait > 10 s for AI
- [ ] 8.6 Link preview title, description and image

## Stage 9. Prove it and hand it over
- [ ] 9.1 Evidence page: least flattering numbers first; dev, review, held-out separately
- [ ] 9.2 README
- [ ] 9.3 Every journey in section 6 run on the live site
- [ ] 9.4 REVIEW.md written
