import "server-only";
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { and, count, eq, gte } from "drizzle-orm";
import { db, schema } from "@/db";
import { htmlToText } from "@/lib/eml";
import { en } from "@/lib/i18n/core";
import { present } from "@/lib/check/present";
import { runCheck, withDeadline, AI_DEADLINE_MS, type AiOutcome } from "@/lib/check/run";
import { safeBrowsingLookup } from "@/lib/check/safebrowsing";
import { rdapLookup } from "@/lib/checks/rdap";
import { readForCheck } from "@/lib/ai/check";
import { pushToUser } from "@/lib/push/send";
import { alertStop } from "@/lib/people/asks";
import { hit } from "@/lib/ai/guard";

/**
 * "Forward an email" (stage 5.4). Resend receives mail for any address on our receiving domain and sends an
 * `email.received` webhook (metadata only). We verify it, fetch the email by API, run the same checks as a pasted
 * message, keep only the result and HoldLine's own reason words, and send a lock-screen alert with no content.
 * The sender is never trusted: anyone can forward to an address they've learned, so the address is random and
 * replaceable, and the result only ever goes to the address's owner inside HoldLine.
 */

/** On only when all three are set. Otherwise the feature is hidden everywhere. */
export function emailForwardingOn(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_WEBHOOK_SECRET && process.env.RESEND_INBOUND_DOMAIN);
}
export const PER_PERSON_PER_DAY = 10;
/** Resend's free plan: 100 emails a day, counting received ones. Stay well below it for the whole account. */
export const ALL_PER_DAY = 80;
/** How far a webhook's timestamp may be from now (Svix's recommended tolerance). */
const TOLERANCE_S = 5 * 60;

/**
 * Svix-style signature check, as Resend uses: HMAC-SHA256 over `${id}.${timestamp}.${rawBody}` with the
 * base64 key after "whsec_", compared with each "v1,<base64>" in the signature header.
 */
export function verifyWebhook(raw: string, h: { id: string | null; timestamp: string | null; signature: string | null }, secret: string, now = Date.now()): boolean {
  if (!h.id || !h.timestamp || !h.signature || !secret.startsWith("whsec_")) return false;
  const ts = Number(h.timestamp);
  if (!Number.isFinite(ts) || Math.abs(now / 1000 - ts) > TOLERANCE_S) return false;
  const key = Buffer.from(secret.slice("whsec_".length), "base64");
  const expected = createHmac("sha256", key).update(`${h.id}.${h.timestamp}.${raw}`).digest();
  return h.signature.split(" ").some((part) => {
    const [v, sig] = part.split(",");
    if (v !== "v1" || !sig) return false;
    const got = Buffer.from(sig, "base64");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

export type ReceivedEvent = { type: string; data?: { email_id?: string; to?: string[]; received_for?: string[] } };
type Received = { from?: string; to?: string[]; subject?: string; text?: string | null; html?: string | null; reply_to?: string[] | string | null; headers?: Record<string, string> };

export function addressFor(token: string): string {
  return `${token}@${process.env.RESEND_INBOUND_DOMAIN}`;
}
const newToken = () => randomBytes(12).toString("base64url").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 14).padEnd(14, "0");

/** The person's address, made the first time they ask for it. */
export async function myAddress(userId: string): Promise<string> {
  const [row] = await db.select().from(schema.emailAddress).where(eq(schema.emailAddress.userId, userId));
  if (row) return addressFor(row.token);
  const token = newToken();
  await db.insert(schema.emailAddress).values({ userId, token }).onConflictDoNothing();
  const [again] = await db.select().from(schema.emailAddress).where(eq(schema.emailAddress.userId, userId));
  return addressFor(again.token);
}
/** A new address; the old one stops working at once. */
export async function replaceAddress(userId: string): Promise<string> {
  const token = newToken();
  await db
    .insert(schema.emailAddress)
    .values({ userId, token })
    .onConflictDoUpdate({ target: schema.emailAddress.userId, set: { token, createdAt: new Date() } });
  return addressFor(token);
}

/** The text that's checked: who it says it's from, where replies go, the subject, then the words. */
export function emailText(r: Received): string {
  const from = r.headers?.from ?? r.headers?.From ?? r.from ?? "";
  const reply = Array.isArray(r.reply_to) ? r.reply_to.join(", ") : (r.reply_to ?? "");
  const body = (r.text && r.text.trim() ? r.text : htmlToText(r.html ?? "")).trim();
  return [from && `From: ${from}`, reply && `Reply-To: ${reply}`, r.subject && `Subject: ${r.subject}`, body].filter(Boolean).join("\n").slice(0, 10_000);
}

/** A bank's payment or card alert: "Did you mean to make this payment?" follows the result. */
export function looksLikePaymentAlert(text: string): boolean {
  return /(?:payment|transaction|purchase|transfer|withdrawal|debit)s?\b[^.\n]{0,40}\b(?:of|for)\s*(?:[£$€₹]|rs\.?|inr|usd|gbp|eur)\s?\d|you(?:['’]ve| have)? (?:just )?(?:paid|sent|spent|made a payment)|card ending|has been (?:debited|charged)|was (?:debited|charged)|se ha realizado un (?:pago|cargo)|डेबिट (?:किया|हुआ)/iu.test(
    text,
  );
}

async function fetchReceived(id: string): Promise<Received | null> {
  const r = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) return null;
  return (await r.json()) as Received;
}

const startOfDay = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

export type InboundOutcome = "checked" | "duplicate" | "not_for_us" | "limit" | "ignored" | "fetch_failed";

/** Handles one verified `email.received` event. Never logs or stores the email, its subject or its sender. */
export async function handleReceived(webhookId: string, ev: ReceivedEvent): Promise<InboundOutcome> {
  if (ev.type !== "email.received" || !ev.data?.email_id) return "ignored";
  // Replays: each delivery id is handled once.
  const fresh = await db.insert(schema.webhookSeen).values({ id: webhookId.slice(0, 200) }).onConflictDoNothing().returning({ id: schema.webhookSeen.id });
  if (!fresh.length) return "duplicate";

  const domain = (process.env.RESEND_INBOUND_DOMAIN ?? "").toLowerCase();
  const tokens = [...(ev.data.to ?? []), ...(ev.data.received_for ?? [])]
    .map((a) => /<?([^<>\s]+)@([^<>\s]+?)>?$/.exec(a.trim().toLowerCase()))
    .filter((m): m is RegExpExecArray => Boolean(m && m[2] === domain))
    .map((m) => m[1]);
  if (!tokens.length) return "not_for_us";
  const [owner] = await db.select().from(schema.emailAddress).where(eq(schema.emailAddress.token, tokens[0]));
  const ownerRow = owner ?? (tokens.length > 1 ? (await db.select().from(schema.emailAddress).where(eq(schema.emailAddress.token, tokens[1])))[0] : undefined);
  if (!ownerRow) return "not_for_us";
  const userId = ownerRow.userId;

  const day = startOfDay();
  const [{ n: mine }] = await db.select({ n: count() }).from(schema.emailCheck).where(and(eq(schema.emailCheck.userId, userId), gte(schema.emailCheck.createdAt, day)));
  const [{ n: all }] = await db.select({ n: count() }).from(schema.emailCheck).where(gte(schema.emailCheck.createdAt, day));
  if (mine >= PER_PERSON_PER_DAY || all >= ALL_PER_DAY) return "limit";

  const received = await fetchReceived(ev.data.email_id).catch(() => null);
  if (!received) {
    // Let Resend's retry try again.
    await db.delete(schema.webhookSeen).where(eq(schema.webhookSeen.id, webhookId.slice(0, 200)));
    return "fetch_failed";
  }
  const text = emailText(received);

  const read = async (t: string): Promise<AiOutcome> => {
    const r = await readForCheck({ text: t, images: [], userId, signedIn: true, ip: null });
    if (r.ok) return { ran: true, reading: r.data };
    if (r.reason === "cap" || r.reason === "quota") return { ran: false, reason: "allowance", message: r.message };
    if (r.reason === "unavailable" || r.reason === "private" || r.reason === "region") return { ran: false, reason: "not_configured", message: r.message };
    return { ran: false, reason: "failed", message: r.message };
  };
  const d = await runCheck({ text, hasImages: false }, { ai: (t) => withDeadline(read(t), AI_DEADLINE_MS), safeBrowsing: (u) => safeBrowsingLookup(u), rdap: (x) => rdapLookup(x) });
  const v = present(d, en);
  await db.insert(schema.emailCheck).values({
    id: randomUUID(),
    userId,
    result: d.result,
    // The notes point to a list of checks that this page doesn't show, so that pointer is left off.
    reasons: [...v.reasons.map((r) => r.text), ...v.notes.map((n) => n.replace(/ The list below (?:shows which|says more)\.$/, ""))].slice(0, 6),
    paymentAlert: looksLikePaymentAlert(text),
  });
  await db.insert(schema.checkHistory).values({ id: randomUUID(), userId, kind: "email", result: d.result });
  // Their own "tell my people when a check says Stop" setting applies, as for a pasted message.
  if (d.result === "stop" && (await hit("stop_alert", userId, 3))) await alertStop(userId).catch(() => []);
  await pushToUser(userId, { title: "HoldLine", body: "The email you forwarded has been checked. Open HoldLine to see what we found.", url: "/email", tag: "email" }).catch(() => "failed");
  return "checked";
}
