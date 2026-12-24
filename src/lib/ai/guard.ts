import "server-only";
import { createHmac } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { CF_DAILY_NEURONS, CF_PUBLIC_SHARE, DAILY_CAP_USD, IP_CALLS_PER_HOUR, USER_CALLS_PER_HOUR } from "./config";

const today = () => new Date().toISOString().slice(0, 10);

export async function spentTodayMicroUsd(): Promise<number> {
  const rows = await db.execute<{ total: string | null }>(
    sql`select coalesce(sum(${schema.aiSpend.microUsd}), 0)::text as total from ${schema.aiSpend} where ${schema.aiSpend.day} = ${today()}`,
  );
  return Number(rows[0]?.total ?? 0);
}

export async function capReached(): Promise<boolean> {
  return (await spentTodayMicroUsd()) >= DAILY_CAP_USD * 1_000_000;
}

export async function recordSpend(model: string, microUsd: number, neurons = 0) {
  await db
    .insert(schema.aiSpend)
    .values({ day: today(), model, microUsd, neurons, calls: 1 })
    .onConflictDoUpdate({
      target: [schema.aiSpend.day, schema.aiSpend.model],
      set: {
        microUsd: sql`${schema.aiSpend.microUsd} + ${microUsd}`,
        neurons: sql`${schema.aiSpend.neurons} + ${neurons}`,
        calls: sql`${schema.aiSpend.calls} + 1`,
      },
    });
}

/** Workers AI days follow UTC, like the ISO date used here. */
export async function neuronsToday(): Promise<number> {
  const rows = await db.execute<{ total: string | null }>(
    sql`select coalesce(sum(${schema.aiSpend.neurons}), 0)::text as total from ${schema.aiSpend} where ${schema.aiSpend.day} = ${today()}`,
  );
  return Number(rows[0]?.total ?? 0);
}

/** The shared free allowance, with about 20% kept for signed-in people. */
export function neuronLimit(signedIn: boolean): number {
  return Math.floor(CF_DAILY_NEURONS * (signedIn ? 1 : CF_PUBLIC_SHARE));
}

/** `estimate` is the call about to be made, so a burst of calls can't all slip under the line together. */
export async function neuronsLeft(signedIn: boolean, estimate = 150): Promise<boolean> {
  return (await neuronsToday()) + estimate < neuronLimit(signedIn);
}

/**
 * Reserve an estimate before calling Workers AI; the real count is added afterwards and the
 * reservation taken back. Stored under a separate row so the daily total errs high while calls run.
 */
export async function reserveNeurons(n: number): Promise<void> {
  await db
    .insert(schema.aiSpend)
    .values({ day: today(), model: "@reserve", microUsd: 0, neurons: n, calls: 0 })
    .onConflictDoUpdate({ target: [schema.aiSpend.day, schema.aiSpend.model], set: { neurons: sql`${schema.aiSpend.neurons} + ${n}` } });
}
/**
 * Cloudflare said no (429): its free allowance is shared with anything else on the account, so our own count
 * can be behind. Count the rest of today as used, so nobody waits on calls that will fail.
 */
export async function markNeuronsUsedUp(): Promise<void> {
  await db
    .insert(schema.aiSpend)
    .values({ day: today(), model: "@used_up", microUsd: 0, neurons: CF_DAILY_NEURONS, calls: 0 })
    .onConflictDoNothing();
}
export async function releaseNeurons(n: number): Promise<void> {
  await db
    .update(schema.aiSpend)
    .set({ neurons: sql`greatest(0, ${schema.aiSpend.neurons} - ${n})` })
    .where(and(eq(schema.aiSpend.day, today()), eq(schema.aiSpend.model, "@reserve")));
}

/** Fixed one-hour window counter. Returns false when over the limit. */
export async function hit(scope: string, subject: string, limit: number): Promise<boolean> {
  const window = Math.floor(Date.now() / 3_600_000);
  // Keyed hash: the table never holds a raw IP address or user id.
  const hashed = createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "holdline-rate").update(`${scope}:${subject}`).digest("base64url").slice(0, 32);
  const key = `${scope}:${hashed}:${window}`;
  const expires = new Date((window + 2) * 3_600_000);
  const rows = await db
    .insert(schema.rateCounter)
    .values({ key, count: 1, expiresAt: expires })
    .onConflictDoUpdate({ target: schema.rateCounter.key, set: { count: sql`${schema.rateCounter.count} + 1` } })
    .returning({ count: schema.rateCounter.count });
  return (rows[0]?.count ?? 0) <= limit;
}

export async function allowAiCall(userId: string | null, ip: string | null) {
  if (userId && !(await hit("ai-user", userId, USER_CALLS_PER_HOUR))) return false;
  if (ip && !(await hit("ai-ip", ip, IP_CALLS_PER_HOUR))) return false;
  return true;
}
