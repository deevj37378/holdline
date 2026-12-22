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
