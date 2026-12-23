import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { hashToken, looksLikeToken, newToken } from "@/lib/share/token";

export const MAX_PEOPLE = 3;
export const INVITE_DAYS = 7;
export type InviteKind = "contact_invite" | "holder_invite";

const t = schema.trustedContact;
const inv = schema.peopleInvite;
const active = isNull(t.removedAt);

export function cleanName(raw: unknown, max = 40): string | null {
  if (typeof raw !== "string") return null;
  // Names appear on lock screens and in pages: plain letters only, no links or markup.
  const s = raw.normalize("NFKC").replace(/[\u0000-\u001f\u007f<>{}[\]\\/@:]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
  return s.length ? s : null;
}

async function activeCount(holderId: string, x: typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0] = db) {
  const [r] = await x.select({ n: sql<number>`count(*)::int` }).from(t).where(and(eq(t.holderId, holderId), active));
  return r?.n ?? 0;
}

/**
 * contact_invite: the older person invites someone to be one of their people.
 * holder_invite: a relative asks the older person to add them. Nothing is active
 * until the older person accepts it on their own device.
 */
export async function createInvite(userId: string, kind: InviteKind, fromName: string, toName: string) {
  if (kind === "contact_invite" && (await activeCount(userId)) >= MAX_PEOPLE) return { ok: false as const, error: `You already have ${MAX_PEOPLE} people. Remove someone first.` };
  const { token, hash } = newToken();
  const id = randomUUID();
  await db.insert(inv).values({ id, kind, tokenHash: hash, createdBy: userId, fromName, toName, expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) });
  return { ok: true as const, id, token };
}

export type InvitePeek =
  | { state: "ok"; kind: InviteKind; fromName: string; toName: string; createdBy: string }
  | { state: "used" | "expired" | "revoked" | "missing" };

/** Reading an invite never changes it. */
export async function peekInvite(token: unknown): Promise<InvitePeek> {
  if (!looksLikeToken(token)) return { state: "missing" };
  const [r] = await db.select().from(inv).where(eq(inv.tokenHash, hashToken(token)));
  if (!r) return { state: "missing" };
  if (r.revokedAt) return { state: "revoked" };
  if (r.usedAt) return { state: "used" };
  if (r.expiresAt < new Date()) return { state: "expired" };
  return { state: "ok", kind: r.kind as InviteKind, fromName: r.fromName, toName: r.toName, createdBy: r.createdBy };
}

export async function acceptInvite(token: unknown, userId: string): Promise<{ ok: true; role: "holder" | "contact" } | { ok: false; error: string }> {
  if (!looksLikeToken(token)) return { ok: false, error: "This link isn't complete. Ask for a new one." };
  return db.transaction(async (tx) => {
    const [r] = await tx.select().from(inv).where(eq(inv.tokenHash, hashToken(token))).for("update");
    if (!r || r.revokedAt) return { ok: false as const, error: "This link was turned off. Ask for a new one." };
    if (r.usedAt) return { ok: false as const, error: "This link has already been used. Ask for a new one." };
    if (r.expiresAt < new Date()) return { ok: false as const, error: "This link has expired. Ask for a new one." };
    if (r.createdBy === userId) return { ok: false as const, error: "This link is for the other person. Send it to them; it won't work on your own account." };
    const kind = r.kind as InviteKind;
    // contact_invite: the creator is the holder. holder_invite: the person accepting is the holder.
    const holderId = kind === "contact_invite" ? r.createdBy : userId;
    const contactId = kind === "contact_invite" ? userId : r.createdBy;
    const holderName = kind === "contact_invite" ? r.fromName : r.toName;
    const contactName = kind === "contact_invite" ? r.toName : r.fromName;
    const [dup] = await tx.select({ id: t.id }).from(t).where(and(eq(t.holderId, holderId), eq(t.contactId, contactId), active));
    if (dup) return { ok: false as const, error: "You're already connected." };
    if ((await activeCount(holderId, tx)) >= MAX_PEOPLE) return { ok: false as const, error: `There are already ${MAX_PEOPLE} trusted people. Someone has to be removed first.` };
    const [last] = await tx.select({ p: sql<number>`coalesce(max(${t.position}), -1)::int` }).from(t).where(and(eq(t.holderId, holderId), active));
    await tx.insert(t).values({ id: randomUUID(), holderId, contactId, contactName, holderName, position: (last?.p ?? -1) + 1, acceptedAt: new Date() });
    await tx.update(inv).set({ usedAt: new Date(), usedBy: userId }).where(eq(inv.id, r.id));
    return { ok: true as const, role: kind === "contact_invite" ? ("contact" as const) : ("holder" as const) };
  });
}

export type PersonRow = { id: string; name: string; alertOnStop: boolean; acceptedAt: Date };

/** Everything the My people page shows for one person. Only their own rows. */
export async function myPeople(userId: string) {
  const trusted = await db
    .select({ id: t.id, name: t.contactName, alertOnStop: t.alertOnStop, acceptedAt: t.acceptedAt })
    .from(t)
    .where(and(eq(t.holderId, userId), active))
    .orderBy(asc(t.position), asc(t.createdAt));
  const helping = await db
    .select({ id: t.id, name: t.holderName, alertOnStop: t.alertOnStop, acceptedAt: t.acceptedAt })
    .from(t)
    .where(and(eq(t.contactId, userId), active))
    .orderBy(asc(t.createdAt));
  const invites = await db
    .select({ id: inv.id, kind: inv.kind, toName: inv.toName, expiresAt: inv.expiresAt })
    .from(inv)
    .where(and(eq(inv.createdBy, userId), isNull(inv.usedAt), isNull(inv.revokedAt), gt(inv.expiresAt, new Date())))
    .orderBy(asc(inv.createdAt));
  return { trusted, helping, invites };
}

/** Either side can end the connection. The older person can remove anyone at any time. */
export async function removeConnection(rowId: string, userId: string): Promise<boolean> {
  const r = await db
    .update(t)
    .set({ removedAt: new Date(), alertOnStop: false })
    .where(and(eq(t.id, rowId), active, or(eq(t.holderId, userId), eq(t.contactId, userId))))
    .returning({ id: t.id });
  return r.length > 0;
}

/** Only the older person can turn the Stop alert on or off. */
export async function setAlertOnStop(rowId: string, holderId: string, on: boolean): Promise<boolean> {
  const r = await db.update(t).set({ alertOnStop: on }).where(and(eq(t.id, rowId), eq(t.holderId, holderId), active)).returning({ id: t.id });
  return r.length > 0;
}

export async function revokeInvite(inviteId: string, userId: string): Promise<boolean> {
  const r = await db
    .update(inv)
    .set({ revokedAt: new Date() })
    .where(and(eq(inv.id, inviteId), eq(inv.createdBy, userId), isNull(inv.usedAt), isNull(inv.revokedAt)))
    .returning({ id: inv.id });
  return r.length > 0;
}

/** The holder's active people, in asking order. */
export async function contactsOf(holderId: string) {
  return db
    .select({ id: t.id, contactId: t.contactId, name: t.contactName, holderName: t.holderName, alertOnStop: t.alertOnStop })
    .from(t)
    .where(and(eq(t.holderId, holderId), active))
    .orderBy(asc(t.position), asc(t.createdAt));
}

/** For the checker: the signed-in person's people, names only. Empty when signed out. */
export async function askPeopleFor(userId: string | null | undefined) {
  if (!userId) return [];
  return (await contactsOf(userId)).map((p) => ({ id: p.id, name: p.name }));
}
