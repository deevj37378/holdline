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
