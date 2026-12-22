# Method: how "Practise the talk" works

**AI reads and talks. Code decides.** The model (1) labels each line the relative says with moves from a fixed list, each with an exact quote, and (2) writes the other person's next line. HoldLine's code keeps the state (`trust`, `defensiveness`, `willingness_to_pause`, each 0 to 100) and decides when the call ends or a pause is agreed. The live, always-current version of this page is `/method` in the app, generated from the same code (`src/lib/rehearsal/engine.ts`, `moves.ts`, `method.ts`).

**The numbers are our design choices for a practice tool, not a validated psychological model.**

## Sources

Practitioner advice, not trial evidence.

- Read in full (22 Dec 2026): Cristina Popov with clinical psychologist Anca Ivu, *How to talk to someone caught in a romance scam who won't listen*, Bitdefender, 6 May 2026. https://www.bitdefender.com/en-us/blog/hotforsecurity/how-to-talk-to-romance-scam-victim
- Intended but **not read** (our fetch tools were refused with HTTP 403), so nothing relies on them: Scamwatch, *Help someone who's being scammed*; AARP, *Scam victims in denial*. A human on the team should read them and confirm or correct the move list.

## Moves and their basis

| Move | Δ trust | Δ defensive | Δ pause | Basis (verbatim from the Bitdefender piece, or marked as ours) |
|---|---|---|---|---|
| Open question | +4 | −4 | +2 | "How could we double-check this safely?" |
| Listens and reflects | +6 | −6 | +3 | "I'm not trying to prove you wrong. I just want to understand." |
| Feeling without blame | +5 | −3 | +3 | "Even subtle reactions—tone of voice, frustration, disbelief—can come across as judgment." |
| Normalises | +4 | −5 | +2 | Ours: lowering shame. Not stated in the source read. |
| Offers to check together | +3 | −2 | +6 | "Let's agree to check together before any big decision" |
| Leaves the choice with them | +5 | −6 | +4 | "You decide. But can we look at a few things together?" |
| Asks for a pause | 0 | +2 | +8 | "…creating small moments of reflection" |
| Accuses | −8 | +12 | −5 | "…they can make the person feel judged or attacked" |
| Shames | −10 | +15 | −6 | as above |
| Ultimatum | −8 | +15 | −8 | Source lists pushing for immediate action ("end this today") as backfiring |
| Piles on evidence | −4 | +8 | −3 | "Rather than presenting conclusions, guide them toward their own." |
| Takes control | −8 | +12 | −6 | Follows from "You decide"; also HoldLine's rule that the person keeps control |
| Mocks the relationship | −10 | +15 | −6 | Ours |

## Other rules (all unit-tested in `tests/unit/engine.test.ts`)

- Start: Unsure 55/30/25; Defensive 40/50/10; Told not to talk to family 30/60/5 (trust/defensive/pause).
- Hurts ×1.2 (Defensive) and ×1.4 (Told not to talk).
- Each move counts once per line; a help move used three lines running counts half; a line with no move lets defensiveness settle by 1.
- Asking for a pause with trust below 45 backfires (+6 defensive).
- A pause is agreed only if asked for, with trust ≥ 60 and pause ≥ 50. Evidence alone never earns one (tested).
- The call ends at defensiveness ≥ 85.
- A tagged move counts only if its quote is in the line (code check).

## Without AI

"Practise without AI" uses the same engine. The relative marks their own moves and the replies are fixed, written lines chosen by state (`src/lib/rehearsal/scripted.ts`), labelled as scripted.
