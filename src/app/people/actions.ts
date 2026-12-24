"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { auth, getSession } from "@/lib/auth";
import { hit } from "@/lib/ai/guard";
import { clientIp, siteOrigin } from "@/lib/request";
import { acceptInvite, cleanName, confirmContact, createInvite, createLostAccessInvite, removeConnection, revokeInvite, setAlertOnStop, type InviteKind } from "@/lib/people/repo";
import { createReminder } from "@/lib/jobs/reminders";
import { pushToUser } from "@/lib/push/send";
import { savePushSub } from "@/lib/push/save";
import { answerAsk, answerCaseRequest, AskPayload, callMe, createCheckAsk, createIsItYou, deleteAsk, requestCase } from "@/lib/people/asks";
import { validKeys, validPushEndpoint } from "@/lib/push/endpoint";
import { getT } from "@/lib/i18n/server";

type Reply<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const BUSY = "That's a lot in a short time. Please wait a few minutes and try again.";
const prod = process.env.NODE_ENV === "production";

/** Signs this device in without a password if it isn't already. The older person never needs one. */
async function userOrGuest(): Promise<string | null> {
  const s = await getSession().catch(() => null);
  if (s) return s.user.id;
  const ip = (await clientIp()) ?? "unknown";
  if (!(await hit("guest_people", ip, prod ? 10 : 1000))) return null;
  const r = await auth.api.signInAnonymous({ headers: await headers() }).catch(() => null);
  return r?.user.id ?? null;
}

async function me(): Promise<string | null> {
  const s = await getSession().catch(() => null);
  return s?.user.id ?? null;
}

export async function createInviteAction(input: { kind: InviteKind; fromName: string; toName: string }): Promise<Reply<{ url: string; message: string }>> {
  if (input.kind !== "contact_invite" && input.kind !== "holder_invite") return { ok: false, error: "Something was missing." };
  const fromName = cleanName(input.fromName);
  const toName = cleanName(input.toName);
  if (!fromName || !toName) return { ok: false, error: "Please fill in both names." };
  const userId = await userOrGuest();
  if (!userId) return { ok: false, error: BUSY };
  if (!(await hit("people_invite", userId, prod ? 10 : 1000))) return { ok: false, error: BUSY };
  const r = await createInvite(userId, input.kind, fromName, toName);
  if (!r.ok) return r;
  const url = `${await siteOrigin()}/join/${r.token}`;
  const { t } = await getT();
  const message = `${
    input.kind === "contact_invite"
      ? t("Hi {name}, I'm using HoldLine to check messages and calls before I reply. Would you be one of the people I can ask?", { name: toName })
      : t("Hi {name}, this sets up HoldLine so you can ask me about a message or call before you reply or pay. Nothing happens until you open it and say yes.", { name: toName })
  } ${url}`;
  revalidatePath("/people");
  return { ok: true, url, message };
}

/** A trusted person helps the older person back in on a new account. Their old account is never touched. */
export async function lostAccessAction(rowId: string): Promise<Reply<{ url: string; message: string }>> {
  const userId = await me();
  if (!userId || typeof rowId !== "string") return { ok: false, error: "Please sign in again." };
  if (!(await hit("people_invite", userId, prod ? 10 : 1000))) return { ok: false, error: BUSY };
  const r = await createLostAccessInvite(userId, rowId);
  if (!r.ok) return r;
  const url = `${await siteOrigin()}/join/${r.token}`;
  revalidatePath("/people");
  return {
    ok: true,
    url,
    message: `${(await getT()).t("This link gets you back into HoldLine on your phone. It starts fresh: your old account isn't opened or deleted. After you press Accept, I'll call you and ask for the code on your screen.")} ${url}`,
  };
}

export async function acceptInviteAction(token: string): Promise<Reply<{ role: "holder" | "contact"; code: string | null }>> {
  const userId = await userOrGuest();
  if (!userId) return { ok: false, error: BUSY };
  if (!(await hit("people_accept", userId, prod ? 20 : 1000))) return { ok: false, error: BUSY };
  const r = await acceptInvite(token, userId);
  revalidatePath("/people");
  return r;
}

export async function confirmContactAction(rowId: string, code: string): Promise<Reply> {
  const userId = await me();
  if (!userId || typeof rowId !== "string") return { ok: false, error: "Please sign in again." };
  if (!(await hit("people_confirm", userId, prod ? 20 : 1000))) return { ok: false, error: BUSY };
  const r = await confirmContact(rowId, userId, code);
  revalidatePath("/people");
  return r;
}

export async function removeConnectionAction(rowId: string): Promise<Reply> {
  const userId = await me();
  if (!userId || typeof rowId !== "string") return { ok: false, error: "Please sign in again." };
  const ok = await removeConnection(rowId, userId);
  // Tell the other person, by name only, as account deletion does: being cut off quietly is how a scammer would want it.
  if (ok) await tellRemoved(rowId, userId).catch(() => null);
  revalidatePath("/people");
  return ok ? { ok: true } : { ok: false, error: "That connection was already removed." };
}

export async function setAlertAction(rowId: string, on: boolean): Promise<Reply> {
  const userId = await me();
  if (!userId || typeof rowId !== "string") return { ok: false, error: "Please sign in again." };
  const ok = await setAlertOnStop(rowId, userId, on === true);
  revalidatePath("/people");
  return ok ? { ok: true } : { ok: false, error: "Only the person who added them can change this." };
}

export async function revokeInviteAction(inviteId: string): Promise<Reply> {
  const userId = await me();
  if (!userId || typeof inviteId !== "string") return { ok: false, error: "Please sign in again." };
  await revokeInvite(inviteId, userId);
  revalidatePath("/people");
  return { ok: true };
}

/** Saves this device for alerts. The endpoint must be a real browser push service. */
export async function savePushAction(sub: { endpoint?: unknown; keys?: unknown }): Promise<Reply> {
  const userId = await me();
  if (!userId) return { ok: false, error: "Please sign in again." };
  if (!(await hit("push_save", userId, prod ? 20 : 1000))) return { ok: false, error: BUSY };
  if (!validPushEndpoint(sub?.endpoint) || !validKeys(sub?.keys)) return { ok: false, error: "This browser's alert service isn't one HoldLine can use." };
  const { p256dh, auth: authKey } = sub.keys;
  if (!(await savePushSub(userId, sub.endpoint, { p256dh, auth: authKey }))) return { ok: false, error: "This browser's alert service isn't one HoldLine can use." };
  return { ok: true };
}

export async function removePushAction(endpoint: string): Promise<Reply> {
  const userId = await me();
  if (!userId || typeof endpoint !== "string") return { ok: false, error: "Please sign in again." };
  await db.delete(schema.pushSubscription).where(and(eq(schema.pushSubscription.endpoint, endpoint), eq(schema.pushSubscription.userId, userId)));
  return { ok: true };
}

/** Sends a check to one person (then the next after 10 minutes) or to everyone. */
export async function askAction(input: { payload: unknown; mode: unknown; firstRowId?: unknown }): Promise<Reply<{ id: string }>> {
  const userId = await me();
  if (!userId) return { ok: false, error: "Add someone you trust first, on My people." };
  if (!(await hit("ask_create", userId, prod ? 20 : 1000))) return { ok: false, error: BUSY };
  const p = AskPayload.safeParse(input?.payload);
  if (!p.success) return { ok: false, error: "This check couldn't be sent. Please check it again and retry." };
  const mode = input.mode === "all" ? "all" : "one_by_one";
  const first = typeof input.firstRowId === "string" ? input.firstRowId : undefined;
  return createCheckAsk(userId, p.data, mode, first);
}

export async function isItYouAction(rowId: string): Promise<Reply<{ id: string }>> {
  const userId = await me();
  if (!userId || typeof rowId !== "string") return { ok: false, error: "Please sign in again." };
  if (!(await hit("ask_create", userId, prod ? 20 : 1000))) return { ok: false, error: BUSY };
  return createIsItYou(userId, rowId);
}

export async function answerAction(askId: string, answer: string): Promise<Reply> {
  const userId = await me();
  if (!userId || typeof askId !== "string") return { ok: false, error: "Please sign in again." };
  if (!(await hit("ask_answer", userId, prod ? 60 : 1000))) return { ok: false, error: BUSY };
  return answerAsk(askId, userId, answer);
}

export async function deleteAskAction(askId: string): Promise<Reply> {
  const userId = await me();
  if (!userId || typeof askId !== "string") return { ok: false, error: "Please sign in again." };
  await deleteAsk(askId, userId);
  revalidatePath("/people");
  return { ok: true };
}

/** After a passkey is added, the account is no longer a throwaway guest account. */
export async function passkeyAddedAction(): Promise<Reply> {
  const userId = await me();
  if (!userId) return { ok: false, error: "Please sign in again." };
  const [pk] = await db.select({ id: schema.passkey.id }).from(schema.passkey).where(eq(schema.passkey.userId, userId)).limit(1);
  if (!pk) return { ok: false, error: "The passkey wasn't saved. Please try again." };
  await db.update(schema.user).set({ isAnonymous: false }).where(eq(schema.user.id, userId));
  // No revalidatePath: the page would drop the passkey box (there's a passkey now) and its "Done" message with it.
  return { ok: true };
}

/** Sends a test alert to the person's own devices, so they can see alerts work before they need one. */
export async function testPushAction(): Promise<Reply<{ status: string }>> {
  const userId = await me();
  if (!userId) return { ok: false, error: "Please sign in again." };
  if (!(await hit("push_test", userId, prod ? 10 : 1000))) return { ok: false, error: BUSY };
  const { pushToUser } = await import("@/lib/push/send");
  const status = await pushToUser(userId, { title: "HoldLine", body: "Test alert: alerts work on this phone", url: "/people", tag: "test" });
  return { ok: true, status };
}

/** "Call me, please" from quiet mode. Says nothing about why, on any screen. */
export async function callMeAction(): Promise<Reply<{ told: { name: string; status: string }[] }>> {
  const userId = await me();
  if (!userId) return { ok: false, error: "Add someone you trust first, on My people." };
  if (!(await hit("call_me", userId, prod ? 6 : 1000))) return { ok: false, error: BUSY };
  const told = await callMe(userId);
  if (!told.length) return { ok: false, error: "Add someone you trust first, on My people." };
  return { ok: true, told };
}

/**
 * "Remind me in 1 hour / tomorrow morning". The phone works out the time (it knows its own clock and
 * time zone). Signs the device in as a guest if needed, saves its alert subscription, then queues the reminder.
 */
export async function remindAction(input: { dueAt: unknown; sub?: { endpoint?: unknown; keys?: unknown } }): Promise<Reply> {
  const due = typeof input.dueAt === "number" ? new Date(input.dueAt) : null;
  const now = Date.now();
  if (!due || Number.isNaN(due.getTime()) || due.getTime() < now + 5 * 60_000 || due.getTime() > now + 2 * 86_400_000) return { ok: false, error: "That time didn't work. Please try again." };
  const userId = await userOrGuest();
  if (!userId) return { ok: false, error: BUSY };
  if (!(await hit("remind", userId, prod ? 10 : 1000))) return { ok: false, error: BUSY };
  if (input.sub) {
    const s = input.sub;
    if (!validPushEndpoint(s.endpoint) || !validKeys(s.keys)) return { ok: false, error: "This browser's alert service isn't one HoldLine can use." };
    if (!(await savePushSub(userId, s.endpoint, s.keys))) return { ok: false, error: "This browser's alert service isn't one HoldLine can use." };
  }
  const subs = await db.select({ id: schema.pushSubscription.id }).from(schema.pushSubscription).where(eq(schema.pushSubscription.userId, userId));
  if (!subs.length) return { ok: false, error: "Alerts aren't on for this phone yet." };
  return createReminder(userId, due);
}

/** A trusted person asks to keep what they were sent as a case. The older person decides on their own phone. */
export async function requestCaseAction(askId: string): Promise<Reply> {
  const userId = await me();
  if (!userId || typeof askId !== "string") return { ok: false, error: "Please sign in again." };
  if (!(await hit("case_request", userId, prod ? 20 : 1000))) return { ok: false, error: BUSY };
  const r = await requestCase(askId, userId);
  if (r.ok) revalidatePath(`/asks/${askId}`);
  return r;
}

/** The older person's yes or no. */
export async function answerCaseRequestAction(askId: string, targetId: string, answer: "yes" | "no"): Promise<Reply> {
  const userId = await me();
  if (!userId || typeof askId !== "string" || typeof targetId !== "string") return { ok: false, error: "Please sign in again." };
  const ok = await answerCaseRequest(askId, userId, targetId, answer);
  return ok ? { ok: true } : { ok: false, error: "That didn't work. Please try again." };
}

async function tellRemoved(rowId: string, userId: string) {
  const [c] = await db
    .select({ holderId: schema.trustedContact.holderId, contactId: schema.trustedContact.contactId, holderName: schema.trustedContact.holderName, contactName: schema.trustedContact.contactName })
    .from(schema.trustedContact)
    .where(eq(schema.trustedContact.id, rowId));
  if (!c) return;
  const other = c.holderId === userId ? c.contactId : c.holderId;
  const leaverName = c.holderId === userId ? c.holderName : c.contactName;
  await pushToUser(other, { title: "HoldLine", body: `${leaverName} is no longer connected with you on HoldLine`, url: "/people", tag: "connection-ended" });
}
