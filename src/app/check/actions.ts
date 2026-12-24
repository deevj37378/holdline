"use server";

import { randomUUID } from "node:crypto";
import { db, schema } from "@/db";
import { alertStop } from "@/lib/people/asks";
import { hasConfirmedConnection } from "@/lib/people/repo";

import { z } from "zod";
import { getSession } from "@/lib/auth";
import { hit } from "@/lib/ai/guard";
import { clientIp } from "@/lib/request";
import { checkScreenshots } from "@/lib/uploads";
import { readForCheck } from "@/lib/ai/check";
import { getT } from "@/lib/i18n/server";
import { AI_DEADLINE_IMAGES_MS, AI_DEADLINE_MS, checkLinks, runCheck, withDeadline, type AiOutcome } from "@/lib/check/run";
import { ASKER, decidePayment, METHOD, PAYEE, PURPOSE, websiteForCheck, YNU as PAY_YNU } from "@/lib/pay/questions";
import { safeBrowsingLookup } from "@/lib/check/safebrowsing";
import { rdapLookup } from "@/lib/checks/rdap";
import { present, type CheckView } from "@/lib/check/present";
import { ASKS, CALLER_TYPES, decideCall, WHO_CALLED, YNU } from "@/lib/check/call";

export type CheckReply = { ok: true; view: CheckView; alerted?: { name: string; status: string }[] } | { ok: false; error: string };

const prod = process.env.NODE_ENV === "production";
/** Over this, a connection's checks still run but skip the AI. Shared connections (libraries, care homes, mobile networks) hit it first. */
const AI_LIMIT = prod ? 30 : 2000;
/** Only real abuse reaches this: nothing runs above it. */
const HARD_LIMIT = prod ? 600 : 20000;
const BUSY = "That's a lot of checks in a short time. Please wait a few minutes and try again.";

async function who() {
  const s = await getSession().catch(() => null);
  const ip = (await clientIp()) ?? "unknown";
  const full = Boolean(s && !(s.user as { isAnonymous?: boolean | null }).isAnonymous);
  // Someone who joined through an invitation has a guest account. It took two people and a code to make,
  // so it counts like a full account for the AI: its own hourly limit and the reserved part of the allowance.
  const connected = !full && s ? await hasConfirmedConnection(s.user.id).catch(() => false) : false;
  return { userId: s?.user.id ?? null, signedIn: full || connected, ip };
}

/**
 * For signed-in people: history keeps the date, type and result, never the message.
 * If they turned on "Tell Anna when a check says Stop", Anna is told the result and type.
 */
async function afterCheck(userId: string | null, kind: "message" | "call" | "payment", result: string) {
  if (!userId) return [];
  try {
    await db.insert(schema.checkHistory).values({ id: randomUUID(), userId, kind, result });
    // At most 3 alerts an hour to their people, however many checks say Stop.
    return result === "stop" && (await hit("stop_alert", userId, 3)) ? await alertStop(userId) : [];
  } catch {
    console.error(JSON.stringify({ check: kind, after: "failed" }));
    return [];
  }
}

async function allowed(userId: string | null, ip: string) {
  if (!(await hit("check_ip_hard", ip, HARD_LIMIT))) return false;
  if (userId && !(await hit("check_user_hard", userId, HARD_LIMIT))) return false;
  return true;
}

/** Whether this check may use the AI. A signed-in person is counted on their own, not by the connection they share. */
async function aiAllowed(userId: string | null, signedIn: boolean, ip: string) {
  // Guest accounts are cheap to make, so only a full account is counted on its own.
  if (userId && signedIn) return hit("check_user_ai", userId, AI_LIMIT);
  return hit("check_ip_ai", ip, AI_LIMIT);
}

/**
 * Checks a message, link or screenshots. Nothing is saved: the text and images
 * live only in this request. Logs say how long it took and the result, never content.
 */
export async function checkMessageAction(form: FormData): Promise<CheckReply> {
  const started = Date.now();
  try {
    const { userId, signedIn, ip } = await who();
    if (!(await allowed(userId, ip))) return { ok: false, error: BUSY };
    const text = String(form.get("text") ?? "").replace(/\u0000/g, "").slice(0, 10_000);
    const files = form.getAll("screenshots").filter((x): x is File => x instanceof File && x.size > 0);
    if (!text.trim() && !files.length) return { ok: false, error: "Paste a message or link, or add a screenshot, then press Check." };
    const shots = await checkScreenshots(files);
    if (!shots.ok) return { ok: false, error: shots.error };

    const useAi = await aiAllowed(userId, signedIn, ip);
    const read = async (t: string): Promise<AiOutcome> => {
      const r = await readForCheck({ text: t, images: shots.images, userId, signedIn, ip });
      if (r.ok) return { ran: true, reading: r.data };
      if (r.reason === "unavailable" || r.reason === "private" || r.reason === "region") return { ran: false, reason: "not_configured", message: r.message };
      if (r.reason === "cap" || r.reason === "quota") return { ran: false, reason: "allowance", message: r.message };
      return { ran: false, reason: "failed", message: r.message };
    };
    const ai = async (t: string): Promise<AiOutcome> =>
      useAi ? withDeadline(read(t), shots.images.length ? AI_DEADLINE_IMAGES_MS : AI_DEADLINE_MS) : { ran: false, reason: "busy" };
    const d = await runCheck(
      { text, hasImages: shots.images.length > 0 },
      { ai, safeBrowsing: (urls) => safeBrowsingLookup(urls), rdap: (domain) => rdapLookup(domain) },
    );
    console.info(JSON.stringify({ check: "message", result: d.result, partial: d.couldntCheckAll, ms: Date.now() - started }));
    return { ok: true, view: present(d, (await getT()).t), alerted: await afterCheck(userId, "message", d.result) };
  } catch {
    console.error(JSON.stringify({ check: "message", failed: true, ms: Date.now() - started }));
    return { ok: false, error: "Something went wrong and the check didn't finish. Please try again." };
  }
}

/**
 * The same check, as a form action, so Check works before the page's JavaScript has loaded
 * (slow connections). The browser posts the form; the text is in the body, never the address.
 */
export async function checkFormAction(_prev: CheckReply | null, form: FormData): Promise<CheckReply | null> {
  return checkMessageAction(form);
}

const CallSchema = z.object({
  caller: z.enum(CALLER_TYPES),
  asked: z.array(z.enum(ASKS)).max(ASKS.length),
  secret: z.enum(YNU),
  threat: z.enum(YNU),
  whoCalled: z.enum(WHO_CALLED),
});

export async function checkCallAction(answers: unknown): Promise<CheckReply> {
  try {
    const { userId, ip } = await who();
    if (!(await allowed(userId, ip))) return { ok: false, error: BUSY };
    const a = CallSchema.safeParse(answers);
    if (!a.success) return { ok: false, error: "Some answers were missing. Please go back and try again." };
    const d = decideCall(a.data);
    console.info(JSON.stringify({ check: "call", result: d.result }));
    return { ok: true, view: present(d, (await getT()).t, "call"), alerted: await afterCheck(userId, "call", d.result) };
  } catch {
    return { ok: false, error: "Something went wrong and the check didn't finish. Please try again." };
  }
}

const yn = z.enum(PAY_YNU).optional();
const PaySchema = z.object({
  payee: z.enum(PAYEE),
  amount: z.string().max(40),
  method: z.enum(METHOD),
  purpose: z.enum(PURPOSE),
  asker: z.enum(ASKER),
  website: z.string().max(500),
  contactedFirst: yn,
  gaveDetails: yn,
  detailsChanged: yn,
  secret: yn,
  lieToBank: yn,
  onPhone: yn,
  metInPerson: yn,
});

/** "I'm about to pay someone". Code only, no AI. A website they entered is checked without opening it. */
export async function checkPaymentAction(answers: unknown): Promise<CheckReply> {
  try {
    const { userId, ip } = await who();
    if (!(await allowed(userId, ip))) return { ok: false, error: BUSY };
    const a = PaySchema.safeParse(answers);
    if (!a.success) return { ok: false, error: "Some answers were missing. Please go back and try again." };
    const site = websiteForCheck(a.data.website);
    const links = site ? await checkLinks(site, { safeBrowsing: (urls) => safeBrowsingLookup(urls), rdap: (domain) => rdapLookup(domain) }, new Date()) : undefined;
    const d = decidePayment(a.data, links);
    console.info(JSON.stringify({ check: "payment", result: d.result }));
    return { ok: true, view: present(d, (await getT()).t, "payment"), alerted: await afterCheck(userId, "payment", d.result) };
  } catch {
    return { ok: false, error: "Something went wrong and the check didn't finish. Please try again." };
  }
}
