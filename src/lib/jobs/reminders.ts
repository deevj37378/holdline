import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { pushToUser } from "@/lib/push/send";
import { enqueue } from "./queue";

const r = schema.reminder;
export const MAX_REMINDERS_AHEAD = 5;

/** Creates a reminder and queues it. The reminder holds only a time. */
export async function createReminder(userId: string, dueAt: Date, now = new Date()) {
  const pending = await db.select({ id: r.id }).from(r).where(and(eq(r.userId, userId), isNull(r.sentAt), gt(r.dueAt, now)));
  if (pending.length >= MAX_REMINDERS_AHEAD) return { ok: false as const, error: "You already have several reminders waiting." };
  const id = randomUUID();
  await db.insert(r).values({ id, userId, dueAt });
  const queued = await enqueue({ type: "remind", id }, (dueAt.getTime() - now.getTime()) / 1000, `remind-${id}`);
  if (!queued) {
    await db.delete(r).where(eq(r.id, id));
    return { ok: false as const, error: "Reminders aren't working right now. Add it to your calendar instead." };
  }
  return { ok: true as const, id };
}

/** Sends a reminder once, even if the queue delivers it twice. */
export async function sendReminder(id: string, now = new Date()) {
  const [row] = await db.select().from(r).where(eq(r.id, id));
  if (!row || row.sentAt) return "skipped";
  // Delivered early (it shouldn't be): leave it for the next delivery.
  if (row.dueAt.getTime() - now.getTime() > 60_000) throw new Error("early");
  const claimed = await db.update(r).set({ sentAt: now }).where(and(eq(r.id, id), isNull(r.sentAt))).returning({ id: r.id });
  if (!claimed.length) return "skipped";
  // Lock screens show this: nothing about the payment, no result, no amount.
  return pushToUser(row.userId, { title: "HoldLine", body: "Your reminder: have another look before you pay.", url: "/pay", tag: `remind-${id}` });
}
