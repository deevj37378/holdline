import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Persona, TaggedMove } from "@/db/schema";
import { requireCaseAccess, NotFoundError } from "@/lib/cases/access";
import { applyTurn, band, INITIAL, DIFFICULTIES, type Difficulty, type Outcome, type State } from "./engine";
import { MOVES, isHelp, type Move } from "./moves";
import { clampPersona, personaFromCase } from "./persona";
import { scriptedReply } from "./scripted";
import { quoteExists } from "@/lib/text/quote";
import { playLine, rewriteLine, tagMoves } from "@/lib/ai/rehearsal";
import { AI_MESSAGES } from "@/lib/ai/call";
import { aiProvider } from "@/lib/ai/config";
import type { ContentKind } from "@/lib/ai/policy";

const id = () => randomUUID();
export const MAX_TURNS = 30;
export const MAX_LINE = 600;

export async function defaultPersona(caseId: string, userId: string): Promise<Persona> {
  await requireCaseAccess(caseId, userId);
  const [c] = await db.select().from(schema.caseTable).where(eq(schema.caseTable.id, caseId));
  const claims = await db.select().from(schema.claim).where(eq(schema.claim.caseId, caseId)).orderBy(asc(schema.claim.createdAt));
  return personaFromCase({ personName: c.personName, claims });
}

/** The sample case is made up; every other case is private. */
export async function caseContent(caseId: string, userId: string): Promise<ContentKind> {
  await requireCaseAccess(caseId, userId);
  const [c] = await db.select({ isSample: schema.caseTable.isSample }).from(schema.caseTable).where(eq(schema.caseTable.id, caseId));
  return c?.isSample ? "fictional" : "private";
}

export async function listRehearsals(caseId: string, userId: string) {
  await requireCaseAccess(caseId, userId);
  return db
    .select({ id: schema.rehearsal.id, difficulty: schema.rehearsal.difficulty, outcome: schema.rehearsal.outcome, mode: schema.rehearsal.mode, createdAt: schema.rehearsal.createdAt, parentId: schema.rehearsal.parentId })
    .from(schema.rehearsal)
    .where(eq(schema.rehearsal.caseId, caseId))
    .orderBy(desc(schema.rehearsal.createdAt))
    .limit(20);
}

export async function startRehearsal(caseId: string, userId: string, input: { difficulty: string; mode: string; persona: Persona }) {
  await requireCaseAccess(caseId, userId);
  const difficulty = (DIFFICULTIES as readonly string[]).includes(input.difficulty) ? (input.difficulty as Difficulty) : "defensive";
  const mode = input.mode === "scripted" ? "scripted" : "ai";
  // The free AI may only be given text we wrote, so edits to the character are ignored there.
  const persona = clampPersona(mode === "ai" && aiProvider() === "gemini-free" ? await defaultPersona(caseId, userId) : input.persona);
  const rid = id();
  await db.insert(schema.rehearsal).values({ id: rid, caseId, createdBy: userId, difficulty, mode, persona });
  return rid;
}

export async function getRehearsal(caseId: string, rid: string, userId: string) {
  const access = await requireCaseAccess(caseId, userId);
  const [r] = await db.select().from(schema.rehearsal).where(and(eq(schema.rehearsal.id, rid), eq(schema.rehearsal.caseId, caseId)));
  if (!r) throw new NotFoundError();
  const turns = await db.select().from(schema.rehearsalTurn).where(eq(schema.rehearsalTurn.rehearsalId, rid)).orderBy(asc(schema.rehearsalTurn.idx));
  return { rehearsal: r, turns, access };
}

export function currentState(r: { difficulty: string }, turns: { stateAfter: State }[]): State {
  return turns.length ? turns[turns.length - 1].stateAfter : INITIAL[r.difficulty as Difficulty];
}

export type TurnResponse = { ok: true } | { ok: false; error: string; needManualTags?: boolean };

/**
 * One turn. The AI tags moves (quotes checked in code) or the relative tags them
 * herself; code updates the state; the AI (or a scripted line) replies to fit it.
 * Nothing is saved unless the whole turn succeeds.
 */
export async function takeTurn(
  caseId: string,
  rid: string,
  userId: string,
  ip: string | null,
  input: { text: string; manualMoves?: string[] },
): Promise<TurnResponse> {
  const { rehearsal: r, turns } = await getRehearsal(caseId, rid, userId);
  if (r.outcome !== "continuing" || r.endedAt) return { ok: false, error: "This practice has finished. Start again or try again from an earlier line." };
  if (turns.length >= MAX_TURNS * 2) return { ok: false, error: "That's a long practice. Have a look at the debrief, then try again from any line." };
  const text = input.text.replace(/\u0000/g, "").trim().slice(0, MAX_LINE);
  if (!text) return { ok: false, error: "Write what you'd say first." };

  const content = await caseContent(caseId, userId);
  const lastReply = [...turns].reverse().find((t) => t.speaker === "person")?.text ?? null;
  let tagged: TaggedMove[];
  if (input.manualMoves) {
    const valid = input.manualMoves.filter((m): m is Move => (MOVES as readonly string[]).includes(m));
    tagged = [...new Set(valid)].map((m) => ({ move: m, quote: "" }));
  } else if (r.mode === "scripted") {
    return { ok: false, error: "Pick which moves your line used.", needManualTags: true };
  } else {
    const t = await tagMoves({ userId, ip, content, line: text, previousReply: lastReply });
    if (!t.ok) return { ok: false, error: `${t.message} You can tag your own line below instead.`, needManualTags: true };
    // Keep only moves whose quote really is in what was said.
    tagged = t.data.moves.filter((m) => m.quote.trim().split(/\s+/).length >= 2 && quoteExists(m.quote, text)).slice(0, 8);
  }

  const recent = turns.filter((t) => t.speaker === "relative").slice(-2).map((t) => t.moves.map((m) => m.move as Move));
  const prev = currentState(r, turns);
  const res = applyTurn(prev, tagged.map((m) => m.move as Move), r.difficulty as Difficulty, recent);

  let reply: string;
  const history = [...turns.map((t) => ({ speaker: t.speaker as "relative" | "person", text: t.text })), { speaker: "relative" as const, text }].slice(-16);
  if (r.mode === "scripted") {
    const used = turns.filter((t) => t.speaker === "person").map((t) => t.text);
    reply = scriptedReply(band(res.state), res.outcome, tagged.map((m) => m.move), used);
  } else {
    const p = await playLine({ userId, ip, content, persona: r.persona, difficulty: r.difficulty as Difficulty, band: band(res.state), outcome: res.outcome, history });
    if (!p.ok) return { ok: false, error: p.message };
    reply = p.data.line.replace(/\u0000/g, "").trim().slice(0, 800) || "…";
  }

  const idx = turns.length;
  await db.transaction(async (tx) => {
    await tx.insert(schema.rehearsalTurn).values([
      { id: id(), rehearsalId: rid, caseId, idx, speaker: "relative", text, moves: tagged, stateAfter: res.state, outcome: res.outcome },
      { id: id(), rehearsalId: rid, caseId, idx: idx + 1, speaker: "person", text: reply, moves: [], stateAfter: res.state, outcome: res.outcome },
    ]);
    await tx
      .update(schema.rehearsal)
      .set({ outcome: res.outcome, endedAt: res.outcome === "continuing" ? null : new Date() })
      .where(eq(schema.rehearsal.id, rid));
    await tx.update(schema.caseTable).set({ talkPractisedAt: new Date(), lastActivityAt: new Date() }).where(eq(schema.caseTable.id, caseId));
  });
  return { ok: true };
}

export async function finishRehearsal(caseId: string, rid: string, userId: string) {
  await getRehearsal(caseId, rid, userId);
  await db.update(schema.rehearsal).set({ endedAt: new Date() }).where(and(eq(schema.rehearsal.id, rid), eq(schema.rehearsal.caseId, caseId)));
}

/** "Try again from here": a new branch with every turn before the relative's line at `turnIdx`. */
export async function branchFrom(caseId: string, rid: string, turnIdx: number, userId: string) {
  const { rehearsal: r, turns } = await getRehearsal(caseId, rid, userId);
  const target = turns.find((t) => t.idx === turnIdx && t.speaker === "relative");
  if (!target) throw new NotFoundError();
  const nid = id();
  const keep = turns.filter((t) => t.idx < turnIdx);
  await db.transaction(async (tx) => {
    await tx.insert(schema.rehearsal).values({
      id: nid,
      caseId,
      createdBy: userId,
      difficulty: r.difficulty,
      mode: r.mode,
      persona: r.persona,
      parentId: rid,
      branchedAtTurn: turnIdx,
    });
    if (keep.length)
      await tx.insert(schema.rehearsalTurn).values(
        keep.map((t) => ({ id: id(), rehearsalId: nid, caseId, idx: t.idx, speaker: t.speaker, text: t.text, moves: t.moves, stateAfter: t.stateAfter, outcome: "continuing" })),
      );
  });
  return nid;
}

export type DebriefLine = { idx: number; text: string; moves: TaggedMove[]; trustDelta: number; defDelta: number };

/** Code-built debrief: which lines opened the conversation and which closed it. */
export function debrief(r: { difficulty: string; branchedAtTurn?: number | null }, turns: { idx: number; speaker: string; text: string; moves: TaggedMove[]; stateAfter: State }[]) {
  const lines: DebriefLine[] = [];
  let prev = INITIAL[r.difficulty as Difficulty];
  for (const t of turns) {
    if (t.speaker === "relative") {
      lines.push({ idx: t.idx, text: t.text, moves: t.moves, trustDelta: t.stateAfter.trust - prev.trust, defDelta: t.stateAfter.defensiveness - prev.defensiveness });
    }
    prev = t.stateAfter;
  }
  const opened = lines.filter(
    (l) => l.moves.some((m) => isHelp(m.move as Move)) && !l.moves.some((m) => !isHelp(m.move as Move)) && (l.trustDelta > 0 || l.defDelta < 0),
  );
  const closed = lines.filter((l) => l.moves.some((m) => !isHelp(m.move as Move)));
  // "One line, rewritten" looks only at this run, not lines copied from an earlier try.
  const fromIdx = r.branchedAtTurn ?? 0;
  const worst = [...closed.filter((l) => l.idx >= fromIdx)].sort((a, b) => b.defDelta - a.defDelta)[0] ?? null;
  return { lines, opened, closed, worst };
}

export async function requestRewrite(caseId: string, rid: string, userId: string, ip: string | null) {
  const { rehearsal: r, turns } = await getRehearsal(caseId, rid, userId);
  if (r.mode !== "ai") return { ok: false as const, error: "Rewriting a line needs the AI." };
  if (r.outcome === "continuing" && !r.endedAt) return { ok: false as const, error: "Finish the practice first." };
  const { worst } = debrief(r, turns);
  if (worst && r.rewrite?.turnIdx === worst.idx) return { ok: true as const };
  if (!worst) return { ok: false as const, error: "None of your lines closed the conversation, so there's nothing to rewrite." };
  const hurts = worst.moves.map((m) => m.move as Move).filter((m) => !isHelp(m));
  const res = await rewriteLine({ userId, ip, content: await caseContent(caseId, userId), line: worst.text, hurts, callsThem: r.persona.callsThem });
  if (!res.ok) return { ok: false as const, error: res.message ?? AI_MESSAGES.error };
  const rewrite = {
    turnIdx: worst.idx,
    original: worst.text,
    rewritten: res.data.rewritten.replace(/\u0000/g, "").slice(0, 600),
    why: res.data.why.replace(/\u0000/g, "").slice(0, 300),
  };
  await db.update(schema.rehearsal).set({ rewrite }).where(eq(schema.rehearsal.id, rid));
  return { ok: true as const };
}

export type { Outcome };
