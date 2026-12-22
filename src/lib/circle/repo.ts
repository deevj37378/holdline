import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireCaseAccess, NotFoundError } from "@/lib/cases/access";
import { combineStatuses, type ClaimStatus } from "@/lib/checks/status";

const id = () => randomUUID();
const clean = (s: unknown, n: number) => String(s ?? "").replace(/\u0000/g, "").trim().slice(0, n);

export const TASK_KINDS = ["call_check", "call_bank", "talk", "other"] as const;
export type TaskKind = (typeof TASK_KINDS)[number];
export const CALL_RESULTS = { confirmed: "supported", denied: "contradicted", unclear: "cannot_confirm" } as const;
export type CallResult = keyof typeof CALL_RESULTS;

async function log(caseId: string, actorId: string, actorName: string, action: string) {
  await db.insert(schema.activity).values({ id: id(), caseId, actorId, actorName: actorName.slice(0, 60), action: action.slice(0, 200) });
  await db.update(schema.caseTable).set({ lastActivityAt: new Date() }).where(eq(schema.caseTable.id, caseId));
}

async function isMember(caseId: string, userId: string) {
  const [m] = await db.select({ u: schema.caseMember.userId }).from(schema.caseMember).where(and(eq(schema.caseMember.caseId, caseId), eq(schema.caseMember.userId, userId)));
  return Boolean(m);
}

export async function circleView(caseId: string, userId: string) {
  const access = await requireCaseAccess(caseId, userId);
  const [[c], members, tasks, notes] = await Promise.all([
    db.select().from(schema.caseTable).where(eq(schema.caseTable.id, caseId)),
    db.select().from(schema.caseMember).where(eq(schema.caseMember.caseId, caseId)).orderBy(asc(schema.caseMember.joinedAt)),
    db.select().from(schema.task).where(eq(schema.task.caseId, caseId)).orderBy(asc(schema.task.createdAt)),
    db.select().from(schema.note).where(eq(schema.note.caseId, caseId)).orderBy(desc(schema.note.createdAt)).limit(100),
  ]);
  if (!c) throw new NotFoundError();
  return { case: c, access, members, tasks, notes };
}

export async function addTask(caseId: string, userId: string, input: { title: string; kind: string; assigneeUserId?: string | null; claimId?: string | null }) {
  const a = await requireCaseAccess(caseId, userId);
  const title = clean(input.title, 200);
  if (!title) return { ok: false as const, error: "Please say what needs doing." };
  const kind = (TASK_KINDS as readonly string[]).includes(input.kind) ? input.kind : "other";
  const assignee = input.assigneeUserId ? clean(input.assigneeUserId, 64) : null;
  if (assignee && !(await isMember(caseId, assignee))) throw new NotFoundError();
  const claimId = input.claimId ? clean(input.claimId, 64) : null;
  if (claimId) {
    const [cl] = await db.select({ id: schema.claim.id }).from(schema.claim).where(and(eq(schema.claim.id, claimId), eq(schema.claim.caseId, caseId)));
    if (!cl) throw new NotFoundError();
  }
  await db.insert(schema.task).values({ id: id(), caseId, title, kind, assigneeUserId: assignee, claimId, createdBy: userId });
  await log(caseId, userId, a.displayName, `Added a task: ${title.slice(0, 80)}`);
  return { ok: true as const };
}

export async function setTaskStatus(caseId: string, userId: string, taskId: string, status: "open" | "done") {
  const a = await requireCaseAccess(caseId, userId);
  const r = await db
    .update(schema.task)
    .set({ status: status === "done" ? "done" : "open" })
    .where(and(eq(schema.task.id, taskId), eq(schema.task.caseId, caseId)))
    .returning({ title: schema.task.title });
  if (!r.length) throw new NotFoundError();
  await log(caseId, userId, a.displayName, `${status === "done" ? "Finished" : "Reopened"}: ${r[0].title.slice(0, 80)}`);
}

export async function assignTask(caseId: string, userId: string, taskId: string, assigneeUserId: string | null) {
  const a = await requireCaseAccess(caseId, userId);
  if (assigneeUserId && !(await isMember(caseId, assigneeUserId))) throw new NotFoundError();
  const r = await db.update(schema.task).set({ assigneeUserId }).where(and(eq(schema.task.id, taskId), eq(schema.task.caseId, caseId))).returning({ id: schema.task.id });
  if (!r.length) throw new NotFoundError();
  await log(caseId, userId, a.displayName, "Changed who is doing a task");
}

/**
 * "Call it yourself": a family member called a number they found themselves.
 * The record becomes a "call" check on the claim. It says who called and
 * where the number came from, because that is what makes it worth anything.
 */
export async function recordCall(
  caseId: string,
  userId: string,
  input: { claimId: string; caller: string; number: string; foundWhere: string; whatWasSaid: string; result: string },
) {
  const a = await requireCaseAccess(caseId, userId);
  if (!(input.result in CALL_RESULTS)) return { ok: false as const, error: "Please choose what they said." };
  const rec = {
    caller: clean(input.caller, 60) || a.displayName,
    number: clean(input.number, 40),
    foundWhere: clean(input.foundWhere, 120),
    whatWasSaid: clean(input.whatWasSaid, 1000),
    result: input.result as CallResult,
  };
  if (!rec.number || !rec.foundWhere) return { ok: false as const, error: "Please add the number you called and where you found it." };
  const [cl] = await db.select().from(schema.claim).where(and(eq(schema.claim.id, clean(input.claimId, 64)), eq(schema.claim.caseId, caseId)));
  if (!cl) throw new NotFoundError();
  const status = CALL_RESULTS[rec.result];
  await db.transaction(async (tx) => {
    await tx.insert(schema.task).values({ id: id(), caseId, title: `Call to check: ${cl.summary.slice(0, 120)}`, kind: "call_check", claimId: cl.id, assigneeUserId: userId, status: "done", callRecord: rec, createdBy: userId });
    await tx.insert(schema.claimCheck).values({
      id: id(),
      caseId,
      claimId: cl.id,
      kind: "call",
      status,
      summary:
        rec.result === "confirmed"
          ? `${rec.caller} called and was told this is true.`
          : rec.result === "denied"
            ? `${rec.caller} called and was told this is not true.`
            : `${rec.caller} called but didn't get a clear answer.`,
      whatWasChecked: `${rec.caller} called ${rec.number}, found on ${rec.foundWhere}.${rec.whatWasSaid ? ` What was said: ${rec.whatWasSaid}` : ""}`,
      cannotProve: "Only as good as the number. If it came from the message or the caller, it proves nothing.",
      sourceUrl: null,
      sourceTitle: null,
      details: { result: rec.result },
    });
    const all = await tx.select({ status: schema.claimCheck.status }).from(schema.claimCheck).where(eq(schema.claimCheck.claimId, cl.id));
    await tx.update(schema.claim).set({ status: combineStatuses(all.map((x) => x.status as ClaimStatus)) }).where(eq(schema.claim.id, cl.id));
  });
  await log(caseId, userId, a.displayName, "Recorded a phone check");
  return { ok: true as const };
}

export async function addNote(caseId: string, userId: string, text: string, shared: boolean) {
  const a = await requireCaseAccess(caseId, userId);
  const t = clean(text, 2000);
  if (!t) return;
  await db.insert(schema.note).values({ id: id(), caseId, authorId: userId, authorName: a.displayName, text: t, shared: Boolean(shared) });
  await log(caseId, userId, a.displayName, shared ? "Added a note they may see" : "Added a family note");
}

/** Only the author can change whether their note is shared. */
export async function setNoteShared(caseId: string, userId: string, noteId: string, shared: boolean) {
  const a = await requireCaseAccess(caseId, userId);
  const r = await db
    .update(schema.note)
    .set({ shared: Boolean(shared) })
    .where(and(eq(schema.note.id, noteId), eq(schema.note.caseId, caseId), eq(schema.note.authorId, userId)))
    .returning({ id: schema.note.id });
  if (!r.length) throw new NotFoundError();
  await log(caseId, userId, a.displayName, shared ? "Shared a note" : "Made a note private");
}

/** One voice: the family agrees who talks to the person, so they aren't hearing it from everyone at once. */
export async function setMainTalker(caseId: string, userId: string, talkerUserId: string | null) {
  const a = await requireCaseAccess(caseId, userId);
  if (talkerUserId && !(await isMember(caseId, talkerUserId))) throw new NotFoundError();
  await db.update(schema.caseTable).set({ mainTalkerUserId: talkerUserId }).where(eq(schema.caseTable.id, caseId));
  await log(caseId, userId, a.displayName, "Changed who leads the conversations");
}

/** Owner can remove a helper. Nobody can remove the owner. */
export async function removeMember(caseId: string, userId: string, memberUserId: string) {
  const a = await requireCaseAccess(caseId, userId, "owner");
  if (memberUserId === userId) return;
  const gone = await db
    .delete(schema.caseMember)
    .where(and(eq(schema.caseMember.caseId, caseId), eq(schema.caseMember.userId, memberUserId), eq(schema.caseMember.role, "helper")))
    .returning({ u: schema.caseMember.userId });
  if (!gone.length) return;
  // Their open links stop working, and they no longer lead or hold tasks.
  await db
    .update(schema.shareLink)
    .set({ revokedAt: new Date() })
    .where(and(eq(schema.shareLink.caseId, caseId), eq(schema.shareLink.createdBy, memberUserId), isNull(schema.shareLink.revokedAt), isNull(schema.shareLink.usedAt)));
  await db.update(schema.task).set({ assigneeUserId: null }).where(and(eq(schema.task.caseId, caseId), eq(schema.task.assigneeUserId, memberUserId)));
  await db.update(schema.caseTable).set({ mainTalkerUserId: null }).where(and(eq(schema.caseTable.id, caseId), eq(schema.caseTable.mainTalkerUserId, memberUserId)));
  await log(caseId, userId, a.displayName, "Removed a helper");
}
