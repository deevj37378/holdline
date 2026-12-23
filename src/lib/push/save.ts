import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

const ps = schema.pushSubscription;

/**
 * Saves a device's alert subscription for this user. An endpoint already saved for someone else moves
 * only if the browser also proves its keys: knowing another phone's endpoint isn't enough to take its alerts.
 */
export async function savePushSub(userId: string, endpoint: string, keys: { p256dh: string; auth: string }): Promise<boolean> {
  const [existing] = await db.select().from(ps).where(eq(ps.endpoint, endpoint));
  if (existing && existing.userId !== userId && (existing.p256dh !== keys.p256dh || existing.auth !== keys.auth)) return false;
  await db
    .insert(ps)
    .values({ id: crypto.randomUUID(), userId, endpoint, p256dh: keys.p256dh, auth: keys.auth })
    .onConflictDoUpdate({ target: ps.endpoint, set: { userId, p256dh: keys.p256dh, auth: keys.auth, createdAt: new Date() } });
  return true;
}
