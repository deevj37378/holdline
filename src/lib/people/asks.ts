import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gt, isNotNull, isNull, lt } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { decryptJson, encryptJson } from "@/lib/crypto";
import { pushToUser, type PushStatus } from "@/lib/push/send";
import { contactsOf } from "./repo";
import { enqueue } from "@/lib/jobs/queue";

export const ESCALATE_MS = 10 * 60_000;
export const ASK_DAYS = 30;

export const CHECK_ANSWERS = ["looks_fine", "dont", "will_call"] as const;
export const YOU_ANSWERS = ["yes_me", "not_me"] as const;
export type Answer = (typeof CHECK_ANSWERS)[number] | (typeof YOU_ANSWERS)[number];
export const ANSWER_WORDS: Record<Answer, string> = {
  looks_fine: "Looks fine to me",
  dont: "Don't do it",
  will_call: "I'll call you",
  yes_me: "Yes, it's me",
  not_me: "No, it isn't me",
};

/** What a trusted person sees. The holder's client sends it; it's checked and stored encrypted. */
export const AskPayload = z.object({
  text: z.string().max(10_000),
  result: z.enum(["stop", "check_first", "nothing_found", "incomplete"]),
  heading: z.string().max(200),
  reasons: z.array(z.object({ text: z.string().max(400), quote: z.string().max(600).nullable() })).max(5),
  action: z.object({ title: z.string().max(200), detail: z.string().max(600) }),
  kind: z.enum(["message", "call", "payment"]),
});
export type AskPayload = z.infer<typeof AskPayload>;

const a = schema.ask;
const at = schema.askTarget;
const tc = schema.trustedContact;
const aad = (id: string) => `ask:${id}`;

async function notify(contactUserId: string, holderName: string, kind: "check" | "is_it_you", askId: string): Promise<PushStatus> {
  return pushToUser(contactUserId, {
    title: "HoldLine",
    body: kind === "check" ? `${holderName} would like your help` : `${holderName} is asking if it's really you`,
    url: `/asks/${askId}`,
    tag: `ask-${askId}`,
  });
}

/** Ask one person first (then the next after 10 minutes), or everyone at once. */
export async function createCheckAsk(holderId: string, payload: AskPayload, mode: "one_by_one" | "all", firstRowId?: string) {
  const people = await contactsOf(holderId);
  if (!people.length) return { ok: false as const, error: "Add someone you trust first, on My people." };
  const ordered = firstRowId ? [...people.filter((p) => p.id === firstRowId), ...people.filter((p) => p.id !== firstRowId)] : people;
  if (firstRowId && ordered[0]?.id !== firstRowId) return { ok: false as const, error: "That person isn't one of your people any more." };
  const id = randomUUID();
  await db.insert(a).values({ id, holderId, kind: "check", result: payload.result, payload: encryptJson(payload, aad(id)), mode });
  const now = new Date();
  const targets = ordered.map((p, i) => ({ id: randomUUID(), askId: id, contactRowId: p.id, askedAt: mode === "all" || i === 0 ? now : null }));
  await db.insert(at).values(targets);
  await Promise.all(
    targets.map(async (tg, i) => {
      if (!tg.askedAt) return;
      const status = await notify(ordered[i].contactId, ordered[i].holderName, "check", id);
      await db.update(at).set({ pushStatus: status }).where(eq(at.id, tg.id));
    }),
  );
  // Moves on after 10 minutes even with every page closed. The holder's page check stays as a backup.
  await enqueue({ type: "advance", id }, ESCALATE_MS / 1000 + 5, `advance-${id}-0`);
  return { ok: true as const, id };
}

/** "Is it really you?": one person, answered on their own signed-in device. */
export async function createIsItYou(holderId: string, rowId: string) {
  const person = (await contactsOf(holderId)).find((p) => p.id === rowId);
  if (!person) return { ok: false as const, error: "That person isn't one of your people any more." };
  const id = randomUUID();
  await db.insert(a).values({ id, holderId, kind: "is_it_you", mode: "all" });
  const tid = randomUUID();
  await db.insert(at).values({ id: tid, askId: id, contactRowId: rowId, askedAt: new Date() });
  const status = await notify(person.contactId, person.holderName, "is_it_you", id);
  await db.update(at).set({ pushStatus: status }).where(eq(at.id, tid));
  return { ok: true as const, id };
}

/**
 * Moves an unanswered ask on: after 10 minutes with no answer, the next person is
 * asked; when nobody is left, the official route is shown. Runs whenever the
 * holder's page checks for an answer, so it needs no background job.
 */
export async function advance(askId: string, now = new Date()) {
  const [row] = await db.select().from(a).where(eq(a.id, askId));
  if (!row || row.closedAt || row.gaveUpAt) return;
  const targets = await db
    .select({ id: at.id, askedAt: at.askedAt, answer: at.answer, removedAt: tc.removedAt, contactId: tc.contactId, holderName: tc.holderName })
    .from(at)
    .innerJoin(tc, eq(tc.id, at.contactRowId))
    .where(eq(at.askId, askId))
    .orderBy(asc(at.askedAt), asc(tc.position), asc(tc.createdAt));
  if (targets.some((x) => x.answer)) return;
  const asked = targets.filter((x) => x.askedAt);
  const latest = Math.max(...asked.map((x) => x.askedAt!.getTime()));
  if (now.getTime() - latest < ESCALATE_MS) return;
  const next = row.kind === "check" && row.mode === "one_by_one" ? targets.find((x) => !x.askedAt && !x.removedAt) : undefined;
  if (!next) {
    await db.update(a).set({ gaveUpAt: now }).where(and(eq(a.id, askId), isNull(a.gaveUpAt)));
    return;
  }
  // Only one request moves it on, even if two pages poll at once.
  const claimed = await db.update(at).set({ askedAt: now }).where(and(eq(at.id, next.id), isNull(at.askedAt))).returning({ id: at.id });
  if (!claimed.length) return;
  const status = await notify(next.contactId, next.holderName, "check", askId);
  await db.update(at).set({ pushStatus: status }).where(eq(at.id, next.id));
}

/** When an open, unanswered ask next needs moving on; null when it's answered, closed or finished. */
export async function nextStepIn(askId: string, now = new Date()): Promise<{ seconds: number; key: string } | null> {
  const [row] = await db.select().from(a).where(eq(a.id, askId));
  if (!row || row.closedAt || row.gaveUpAt) return null;
  const targets = await db.select({ askedAt: at.askedAt, answer: at.answer }).from(at).where(eq(at.askId, askId));
  if (targets.some((x) => x.answer)) return null;
  const latest = Math.max(...targets.filter((x) => x.askedAt).map((x) => x.askedAt!.getTime()));
  if (!Number.isFinite(latest)) return null;
  return { seconds: Math.max(5, (latest + ESCALATE_MS - now.getTime()) / 1000 + 5), key: String(latest) };
}

/** "Call me, please": tells everyone they trust, without saying why. Lock screens show only this. */
export async function callMe(holderId: string) {
  const people = await contactsOf(holderId);
  return Promise.all(
    people.map(async (p) => ({ name: p.name, status: await pushToUser(p.contactId, { title: "HoldLine", body: `${p.holderName} would like you to call them`, url: "/people", tag: "call-me" }) })),
  );
}

export type TargetStatus = { name: string; asked: boolean; push: PushStatus | null; answer: Answer | null; answeredAt: string | null; removed: boolean };
export type CaseConsent = null | "asked" | "yes" | "no";
export type CaseRequest = { targetId: string; name: string; answer: "yes" | "no" | null };
export type HolderAskView = {
  id: string;
  kind: "check" | "is_it_you";
  result: string | null;
  createdAt: string;
  gaveUp: boolean;
  targets: TargetStatus[];
  sent: { heading: string; reasons: string[]; kind: AskPayload["kind"] } | null;
  caseRequests: CaseRequest[];
};

/** The older person's view of their own ask. Null for anyone else. */
export async function holderAsk(askId: string, holderId: string, now = new Date()): Promise<HolderAskView | null> {
  const [row] = await db.select().from(a).where(and(eq(a.id, askId), eq(a.holderId, holderId)));
  if (!row) return null;
  await advance(askId, now);
  const [fresh] = await db.select({ gaveUpAt: a.gaveUpAt }).from(a).where(eq(a.id, askId));
  const targets = await db
    .select({ targetId: at.id, name: tc.contactName, askedAt: at.askedAt, push: at.pushStatus, answer: at.answer, answeredAt: at.answeredAt, removedAt: tc.removedAt, caseRequestedAt: at.caseRequestedAt, caseAnswer: at.caseAnswer })
    .from(at)
    .innerJoin(tc, eq(tc.id, at.contactRowId))
    .where(eq(at.askId, askId))
    .orderBy(asc(at.askedAt), asc(tc.position), asc(tc.createdAt));
  return {
    id: row.id,
    kind: row.kind as HolderAskView["kind"],
    result: row.result,
    createdAt: row.createdAt.toISOString(),
    gaveUp: Boolean(fresh?.gaveUpAt),
    sent: summary(row),
    caseRequests: targets
      .filter((x) => x.caseRequestedAt && !x.removedAt)
      .map((x) => ({ targetId: x.targetId, name: x.name, answer: (x.caseAnswer as "yes" | "no" | null) ?? null })),
    targets: targets.map((x) => ({
      name: x.name,
      asked: Boolean(x.askedAt),
      push: (x.push as PushStatus | null) ?? null,
      answer: (x.answer as Answer | null) ?? null,
      answeredAt: x.answeredAt?.toISOString() ?? null,
      removed: Boolean(x.removedAt),
    })),
  };
}

/** The older person's own reminder of what they sent: heading and reasons, not the message. */
function summary(row: { id: string; payload: string | null }) {
  if (!row.payload) return null;
  const p = AskPayload.safeParse(decryptJson(row.payload, aad(row.id)));
  return p.success ? { heading: p.data.heading, reasons: p.data.reasons.map((r) => r.text), kind: p.data.kind } : null;
}

export type ContactAskView = {
  id: string;
  kind: "check" | "is_it_you";
  holderName: string;
  createdAt: string;
  payload: AskPayload | null;
  myAnswer: Answer | null;
  others: { answer: Answer }[];
  /** Whether the older person has agreed to this person keeping it as a case. */
  caseConsent: CaseConsent;
};

/**
 * A trusted person's view. Only someone who was actually asked, and hasn't been
 * removed, sees anything: a stranger, a removed contact or a contact still
 * waiting in the queue all get null.
 */
export async function contactAsk(askId: string, userId: string): Promise<ContactAskView | null> {
  const [mine] = await db
    .select({ targetId: at.id, answer: at.answer, holderName: tc.holderName, caseRequestedAt: at.caseRequestedAt, caseAnswer: at.caseAnswer })
    .from(at)
    .innerJoin(tc, eq(tc.id, at.contactRowId))
    .where(and(eq(at.askId, askId), eq(tc.contactId, userId), isNull(tc.removedAt), isNotNull(at.askedAt)));
  if (!mine) return null;
  const [row] = await db.select().from(a).where(eq(a.id, askId));
  if (!row || row.createdAt < new Date(Date.now() - ASK_DAYS * 86_400_000)) return null;
  const others = await db
    .select({ answer: at.answer })
    .from(at)
    .where(and(eq(at.askId, askId), isNotNull(at.answer)));
  let payload: AskPayload | null = null;
  if (row.payload) {
    const parsed = AskPayload.safeParse(decryptJson(row.payload, aad(row.id)));
    payload = parsed.success ? parsed.data : null;
  }
  return {
    id: row.id,
    kind: row.kind as ContactAskView["kind"],
    holderName: mine.holderName,
    createdAt: row.createdAt.toISOString(),
    payload,
    myAnswer: (mine.answer as Answer | null) ?? null,
    others: others.filter((o) => o.answer && o.answer !== mine.answer).map((o) => ({ answer: o.answer as Answer })),
    caseConsent: mine.caseAnswer === "yes" ? "yes" : mine.caseAnswer === "no" ? "no" : mine.caseRequestedAt ? "asked" : null,
  };
}

/**
 * A trusted person asks to keep what was sent as a case. Nothing is copied: the older person is
 * alerted (name only) and decides on their own device. Asking twice doesn't alert twice.
 */
export async function requestCase(askId: string, userId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const view = await contactAsk(askId, userId);
  if (!view || view.kind !== "check" || !view.payload) return { ok: false, error: "This request isn't available." };
  if (view.caseConsent) return { ok: true };
  const [mine] = await db
    .select({ targetId: at.id, contactName: tc.contactName, holderId: tc.holderId })
    .from(at)
    .innerJoin(tc, eq(tc.id, at.contactRowId))
    .where(and(eq(at.askId, askId), eq(tc.contactId, userId), isNull(tc.removedAt)));
  if (!mine) return { ok: false, error: "This request isn't available." };
  const r = await db.update(at).set({ caseRequestedAt: new Date() }).where(and(eq(at.id, mine.targetId), isNull(at.caseRequestedAt))).returning({ id: at.id });
  if (r.length) await pushToUser(mine.holderId, { title: "HoldLine", body: `${mine.contactName} has a question for you`, url: `/asks/${askId}`, tag: `ask-${askId}` });
  return { ok: true };
}

/** Only the older person, on their own account, answers. They can change their mind until a case is made. */
export async function answerCaseRequest(askId: string, holderId: string, targetId: string, answer: unknown): Promise<boolean> {
  if (answer !== "yes" && answer !== "no") return false;
  const [own] = await db.select({ id: a.id }).from(a).where(and(eq(a.id, askId), eq(a.holderId, holderId)));
  if (!own) return false;
  const r = await db
    .update(at)
    .set({ caseAnswer: answer, caseAnsweredAt: new Date() })
    .where(and(eq(at.id, targetId), eq(at.askId, askId), isNotNull(at.caseRequestedAt)))
    .returning({ id: at.id });
  return r.length > 0;
}

/** What a new case starts with, only once the older person said yes. Null otherwise. */
export async function caseSeed(askId: string, userId: string): Promise<{ holderName: string; messages: string; notes: string } | null> {
  const view = await contactAsk(askId, userId);
  if (!view || view.caseConsent !== "yes" || !view.payload) return null;
  const p = view.payload;
  const what = p.kind === "call" ? "a phone call" : p.kind === "payment" ? "a payment" : "a message";
  const notes = [
    `${view.holderName} asked me to look at ${what} on ${view.createdAt.slice(0, 10)}.`,
    `HoldLine showed them: ${p.heading}`,
    ...p.reasons.map((r) => `- ${r.text}`),
  ].join("\n");
  return { holderName: view.holderName, messages: p.kind === "message" ? p.text : "", notes: p.kind === "message" ? notes : `${notes}\n\nWhat they told HoldLine:\n${p.text}` };
}

export async function answerAsk(askId: string, userId: string, answer: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const [row] = await db.select({ kind: a.kind, holderId: a.holderId, createdAt: a.createdAt }).from(a).where(eq(a.id, askId));
  if (!row || row.createdAt < new Date(Date.now() - ASK_DAYS * 86_400_000)) return { ok: false, error: "This request isn't available." };
  const allowed: readonly string[] = row.kind === "check" ? CHECK_ANSWERS : YOU_ANSWERS;
  if (typeof answer !== "string" || !allowed.includes(answer)) return { ok: false, error: "Choose one of the answers." };
  const [mine] = await db
    .select({ targetId: at.id, contactName: tc.contactName, current: at.answer })
    .from(at)
    .innerJoin(tc, eq(tc.id, at.contactRowId))
    .where(and(eq(at.askId, askId), eq(tc.contactId, userId), isNull(tc.removedAt), isNotNull(at.askedAt)));
  if (!mine) return { ok: false, error: "This request isn't available." };
  if (mine.current === answer) return { ok: true };
  await db.update(at).set({ answer, answeredAt: new Date() }).where(eq(at.id, mine.targetId));
  await pushToUser(row.holderId, { title: "HoldLine", body: `${mine.contactName} answered`, url: `/asks/${askId}`, tag: `ask-${askId}` });
  return { ok: true };
}

/** The older person can delete an ask at any time; it's deleted after 30 days anyway. */
export async function deleteAsk(askId: string, holderId: string): Promise<boolean> {
  const r = await db.delete(a).where(and(eq(a.id, askId), eq(a.holderId, holderId))).returning({ id: a.id });
  return r.length > 0;
}

/** Requests waiting for this person, newest first. */
export async function asksForMe(userId: string) {
  const since = new Date(Date.now() - ASK_DAYS * 86_400_000);
  return db
    .select({ id: a.id, kind: a.kind, holderName: tc.holderName, createdAt: a.createdAt, answer: at.answer })
    .from(at)
    .innerJoin(tc, eq(tc.id, at.contactRowId))
    .innerJoin(a, eq(a.id, at.askId))
    .where(and(eq(tc.contactId, userId), isNull(tc.removedAt), isNotNull(at.askedAt), gt(a.createdAt, since)))
    .orderBy(desc(a.createdAt))
    .limit(20);
}

/** The older person's own recent asks. */
export async function myAsks(holderId: string) {
  return db.select({ id: a.id, kind: a.kind, result: a.result, createdAt: a.createdAt }).from(a).where(eq(a.holderId, holderId)).orderBy(desc(a.createdAt)).limit(10);
}

/**
 * "Tell Anna when a check says Stop": result and type only, never the message.
 * Returns who was told and whether it reached them.
 */
// The kind of check isn't sent: the lock screen says only that they'd like you to look.
export async function alertStop(holderId: string): Promise<{ name: string; status: PushStatus }[]> {
  const people = (await contactsOf(holderId)).filter((p) => p.alertOnStop);
  return Promise.all(
    people.map(async (p) => ({
      name: p.name,
      status: await pushToUser(p.contactId, { title: "HoldLine", body: `${p.holderName} would like you to look at something`, url: "/people", tag: "stop-alert" }),
    })),
  );
}

export async function purgeAsks(now = new Date()) {
  const r = await db
    .delete(a)
    .where(lt(a.createdAt, new Date(now.getTime() - ASK_DAYS * 86_400_000)))
    .returning({ id: a.id });
  return r.length;
}


/**
 * Inside the app, for a trusted person the older person chose to tell about Stop results:
 * what kind of check said Stop, and when, in the last 7 days. Never the message.
 */
export async function stopAlertsFor(contactUserId: string, now = new Date()) {
  const h = schema.checkHistory;
  return db
    .select({ holderName: tc.holderName, kind: h.kind, at: h.createdAt })
    .from(tc)
    .innerJoin(h, and(eq(h.userId, tc.holderId), eq(h.result, "stop"), gt(h.createdAt, new Date(now.getTime() - 7 * 86_400_000))))
    .where(and(eq(tc.contactId, contactUserId), eq(tc.alertOnStop, true), isNull(tc.removedAt), isNotNull(tc.confirmedAt), gt(h.createdAt, tc.acceptedAt)))
    .orderBy(desc(h.createdAt))
    .limit(10);
}
