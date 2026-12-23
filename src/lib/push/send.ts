import "server-only";
import * as webpush from "web-push";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { validPushEndpoint } from "./endpoint";

export type PushStatus = "sent" | "failed" | "no_device";
/** What appears on a lock screen. Never message content: just who wants what. */
export type PushNote = { title: string; body: string; url: string; tag?: string };

let ready: boolean | null = null;
function setup(): boolean {
  if (ready !== null) return ready;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || process.env.BETTER_AUTH_URL;
  ready = Boolean(pub && priv && subject);
  if (ready) webpush.setVapidDetails(subject!, pub!, priv!);
  return ready;
}

export function pushPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null;
}

/** Sends to every device the person turned alerts on for. Gone subscriptions are removed. */
export async function pushToUser(userId: string, note: PushNote): Promise<PushStatus> {
  const subs = await db.select().from(schema.pushSubscription).where(eq(schema.pushSubscription.userId, userId));
  if (!subs.length) return "no_device";
  if (!setup()) return "failed";
  const payload = JSON.stringify({ title: note.title.slice(0, 80), body: note.body.slice(0, 160), url: /^\/(?![\/\\])/.test(note.url) ? note.url : "/", tag: note.tag });
  let any = false;
  await Promise.all(
    subs.map(async (s) => {
      if (!validPushEndpoint(s.endpoint)) return;
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 6, urgency: "high", timeout: 8000 });
        any = true;
        await db.update(schema.pushSubscription).set({ lastOkAt: new Date() }).where(eq(schema.pushSubscription.id, s.id));
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.delete(schema.pushSubscription).where(and(eq(schema.pushSubscription.id, s.id), eq(schema.pushSubscription.userId, userId)));
        // Status code only: never the endpoint, which identifies a device.
        console.warn(JSON.stringify({ push: "failed", status: code ?? null }));
      }
    }),
  );
  return any ? "sent" : "failed";
}
