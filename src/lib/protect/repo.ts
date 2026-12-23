import "server-only";
import { and, eq, isNotNull, isNull, lt, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { pushToUser } from "@/lib/push/send";
import { doneCount, jobsFor, parseProtect, type ProtectProgress } from "./jobs";

const p = schema.protectProgress;
const tc = schema.trustedContact;
export const CHECK_IN_DAYS = 91;

export async function getProtect(userId: string) {
  const [row] = await db.select().from(p).where(eq(p.userId, userId));
  if (!row) return null;
  return { progress: parseProtect(row.data), shared: row.shared, checkIn: row.checkIn };
}

/** Saves progress. Only job states and phone/email type: nothing else is accepted. */
export async function saveProtect(userId: string, progress: ProtectProgress, opts: { shared?: boolean; checkIn?: boolean } = {}) {
  const data = JSON.stringify({ ...progress, updatedAt: new Date().toISOString() });
  const set: Partial<typeof p.$inferInsert> = { data, updatedAt: new Date() };
  if (opts.shared !== undefined) set.shared = opts.shared;
  if (opts.checkIn !== undefined) {
    set.checkIn = opts.checkIn;
    if (opts.checkIn) set.lastCheckInAt = new Date();
  }
  await db
    .insert(p)
    .values({ userId, data, shared: opts.shared ?? false, checkIn: opts.checkIn ?? false, lastCheckInAt: opts.checkIn ? new Date() : null })
    .onConflictDoUpdate({ target: p.userId, set });
}

/** For a trusted person: progress of the people they help who chose to share it. "3 of 8 done", nothing more. */
export async function sharedProtectFor(contactUserId: string) {
  const rows = await db
    .select({ id: tc.id, holderName: tc.holderName, data: p.data })
    .from(tc)
    .innerJoin(p, and(eq(p.userId, tc.holderId), eq(p.shared, true)))
    .where(and(eq(tc.contactId, contactUserId), isNull(tc.removedAt), isNotNull(tc.confirmedAt)));
  return rows.flatMap((r) => {
    const prog = parseProtect(r.data);
    if (!prog?.answers) return [];
    return [{ id: r.id, holderName: r.holderName, ...doneCount(jobsFor(prog.answers), prog) }];
  });
}

/** The 3-month check-in, run by the daily schedule. The alert says only that it's time. */
export async function sendCheckIns(now = new Date()) {
  const due = await db
    .select({ userId: p.userId })
    .from(p)
    .where(and(eq(p.checkIn, true), or(isNull(p.lastCheckInAt), lt(p.lastCheckInAt, new Date(now.getTime() - CHECK_IN_DAYS * 86_400_000)))));
  let sent = 0;
  for (const d of due) {
    // Claim first, so two runs can't both send.
    const claimed = await db
      .update(p)
      .set({ lastCheckInAt: now })
      .where(and(eq(p.userId, d.userId), or(isNull(p.lastCheckInAt), lt(p.lastCheckInAt, new Date(now.getTime() - CHECK_IN_DAYS * 86_400_000)))))
      .returning({ u: p.userId });
    if (!claimed.length) continue;
    if ((await pushToUser(d.userId, { title: "HoldLine", body: "Time for your 3-month check-up. It takes a few minutes.", url: "/protect", tag: "check-in" })) === "sent") sent++;
  }
  return { due: due.length, sent };
}
