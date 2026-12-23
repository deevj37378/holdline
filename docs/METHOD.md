# Method: the conversation guidance on the call card

The rehearsal ("Practise the talk") was retired on 23 December 2026 when HoldLine became a product for real use (see `docs/DECISIONS.md`). Its sourced guidance now lives on the printable **call card** (`/cases/[id]/call-card`), built by code in `src/lib/talk/call-card.ts` with no AI.

**This is practitioner advice, not trial evidence.**

## Source

- Read in full (22 Dec 2026): Cristina Popov with clinical psychologist Anca Ivu, *How to talk to someone caught in a romance scam who won't listen*, Bitdefender, 6 May 2026. https://www.bitdefender.com/en-us/blog/hotforsecurity/how-to-talk-to-romance-scam-victim
- Intended but **not read** (our fetch tools were refused with HTTP 403), so nothing relies on them: Scamwatch, *Help someone who's being scammed*; AARP's page on people who don't believe they've been scammed.

## What tends to help, and what to avoid

Each item and its basis is in `src/lib/talk/moves.ts` and `src/lib/talk/sources.ts`.

| Item | Basis (verbatim from the Bitdefender piece, or marked as ours) |
|---|---|
| Asks an open question | "How could we double-check this safely?" |
| Listens and reflects back | "I'm not trying to prove you wrong. I just want to understand." |
| Shares a feeling without blame | "Even subtle reactions—tone of voice, frustration, disbelief—can come across as judgment." |
| Makes it normal | Ours: lowering shame. Not stated in the source read. |
| Offers to check together | "Let's agree to check together before any big decision" |
| Leaves the choice with them | "You decide. But can we look at a few things together?" |
| Asks for a pause | "…creating small moments of reflection" |
| Accuses / Shames | "…they can make the person feel judged or attacked" |
| Gives an ultimatum | Source lists pushing for immediate action ("end this today") as backfiring |
| Piles on evidence | "Rather than presenting conclusions, guide them toward their own." |
| Takes control | Follows from "You decide"; also HoldLine's rule that the person keeps control |
| Mocks the relationship | Ours |
