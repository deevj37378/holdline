import "server-only";
import { randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { decrypt, encrypt } from "@/lib/crypto";
import { and, asc, eq, gt, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { hashToken, looksLikeToken, newToken } from "@/lib/share/token";

export const MAX_PEOPLE = 3;
export const INVITE_DAYS = 7;
export type InviteKind = "contact_invite" | "holder_invite" | "lost_access";

const t = schema.trustedContact;
const inv = schema.peopleInvite;
const active = isNull(t.removedAt);

export function cleanName(raw: unknown, max = 40): string | null {
  if (typeof raw !== "string") return null;
  // Names appear on lock screens and in pages: plain letters only, no links or markup.
  const s = raw.normalize("NFKC").replace(/[\u0000-\u001f\u007f<>{}[\]\\/@:\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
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

/**
 * "I've lost access": someone the older person trusts sends a fresh invitation. The older person
 * starts a new, empty account with it; the old account is never opened, moved or deleted, so a
 * trusted person can never take one over. Only an existing, confirmed contact can send one.
 */
export async function createLostAccessInvite(contactId: string, rowId: string) {
  const [row] = await db.select().from(t).where(and(eq(t.id, rowId), eq(t.contactId, contactId), active, isNotNull(t.confirmedAt)));
  if (!row) return { ok: false as const, error: "That connection has ended." };
  return createInvite(contactId, "lost_access", row.contactName, row.holderName);
}

export type InvitePeek =
  | { state: "ok"; kind: InviteKind; fromName: string; toName: string; createdBy: string }
  | { state: "used"; usedBy: string | null; createdBy: string; kind: InviteKind; fromName: string }
  | { state: "expired" | "revoked" | "missing" };

/** Reading an invite never changes it. */
export async function peekInvite(token: unknown): Promise<InvitePeek> {
  if (!looksLikeToken(token)) return { state: "missing" };
  const [r] = await db.select().from(inv).where(eq(inv.tokenHash, hashToken(token)));
  if (!r) return { state: "missing" };
  if (r.revokedAt) return { state: "revoked" };
  if (r.usedAt) return { state: "used", usedBy: r.usedBy, createdBy: r.createdBy, kind: r.kind as InviteKind, fromName: r.fromName };
  if (r.expiresAt < new Date()) return { state: "expired" };
  return { state: "ok", kind: r.kind as InviteKind, fromName: r.fromName, toName: r.toName, createdBy: r.createdBy };
}

const codeAad = (rowId: string) => `confirm:${rowId}`;
const sameCode = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const MAX_CONFIRM_TRIES = 5;

export async function acceptInvite(token: unknown, userId: string): Promise<{ ok: true; role: "holder" | "contact"; code: string | null } | { ok: false; error: string }> {
  if (!looksLikeToken(token)) return { ok: false, error: "This link isn't complete. Ask for a new one." };
  return db.transaction(async (tx) => {
    const [r] = await tx.select().from(inv).where(eq(inv.tokenHash, hashToken(token))).for("update");
    if (r) {
      // One accept at a time per older person, so two links accepted together can't pass the limit of three.
      const holder = r.kind === "contact_invite" ? r.createdBy : userId;
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"people:" + holder}))`);
    }
    if (!r || r.revokedAt) return { ok: false as const, error: "This link was turned off. Ask for a new one." };
    if (r.usedAt) return { ok: false as const, error: "This link has already been used. Ask for a new one." };
    if (r.expiresAt < new Date()) return { ok: false as const, error: "This link has expired. Ask for a new one." };
    if (r.createdBy === userId) return { ok: false as const, error: "This link is for the other person. Send it to them; it won't work on your own account." };
    const kind = r.kind as InviteKind;
    // contact_invite: the creator is the holder. holder_invite: the person accepting is the holder.
    // lost_access works like holder_invite: the person accepting is the older person, on a new account.
    const holderId = kind === "contact_invite" ? r.createdBy : userId;
    const contactId = kind === "contact_invite" ? userId : r.createdBy;
    const holderName = kind === "contact_invite" ? r.fromName : r.toName;
    const contactName = kind === "contact_invite" ? r.toName : r.fromName;
    const [dup] = await tx.select({ id: t.id }).from(t).where(and(eq(t.holderId, holderId), eq(t.contactId, contactId), active));
    if (dup) return { ok: false as const, error: "You're already connected." };
    if ((await activeCount(holderId, tx)) >= MAX_PEOPLE) return { ok: false as const, error: `There are already ${MAX_PEOPLE} trusted people. Someone has to be removed first.` };
    const [last] = await tx.select({ p: sql<number>`coalesce(max(${t.position}), -1)::int` }).from(t).where(and(eq(t.holderId, holderId), active));
    // Every connection waits for a code read out on a call the right person makes. A link the older person
    // sent could have been forwarded; a "set up HoldLine for me" link could come from someone pretending to be
    // family, so the older person calls that relative on the number they already had and types the code on
    // the relative's screen. A "lost access" link is checked the other way round.
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const now = new Date();
    const rowId = randomUUID();
    await tx.insert(t).values({
      id: rowId,
      holderId,
      contactId,
      contactName,
      holderName,
      position: (last?.p ?? -1) + 1,
      acceptedAt: now,
      confirmedAt: code ? null : now,
      confirmCodeHash: code ? encrypt(code, codeAad(rowId)) : null,
      confirmBy: kind === "lost_access" ? "contact" : "holder",
    });
    await tx.update(inv).set({ usedAt: now, usedBy: userId }).where(eq(inv.id, r.id));
    return { ok: true as const, role: kind === "contact_invite" ? ("contact" as const) : ("holder" as const), code: kind === "contact_invite" ? code : null };
  });
}

/**
 * The older person types the code the new contact sees. Five wrong tries remove the
 * pending connection, so the code can't be guessed.
 */
export async function confirmContact(rowId: string, userId: string, code: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const [row] = await db.select().from(t).where(and(eq(t.id, rowId), active, isNull(t.confirmedAt)));
  // Only the side that's meant to type the code can confirm.
  const mine = row && (row.confirmBy === "contact" ? row.contactId === userId : row.holderId === userId);
  if (!row || !mine || !row.confirmCodeHash) return { ok: false, error: "There's nothing waiting to be confirmed." };
  const other = row.confirmBy === "contact" ? row.holderName : row.contactName;
  const clean = typeof code === "string" ? code.replace(/\D/g, "") : "";
  if (clean.length === 6 && sameCode(clean, decrypt(row.confirmCodeHash, codeAad(row.id)))) {
    await db.update(t).set({ confirmedAt: new Date(), confirmCodeHash: null }).where(eq(t.id, rowId));
    return { ok: true };
  }
  const tries = row.confirmTries + 1;
  if (tries >= MAX_CONFIRM_TRIES) {
    await db.update(t).set({ removedAt: new Date(), confirmCodeHash: null, confirmTries: tries }).where(eq(t.id, rowId));
    return { ok: false, error: `That code was wrong ${MAX_CONFIRM_TRIES} times, so this connection was cancelled. Make a new link and send it again.` };
  }
  await db.update(t).set({ confirmTries: tries }).where(eq(t.id, rowId));
  return { ok: false, error: `That code doesn't match. Check it with ${other} on a call you make yourself. ${MAX_CONFIRM_TRIES - tries} tries left.` };
}

/** The new contact's own view of the code, until the older person confirms it. */
export async function pendingCodesFor(userId: string) {
  // The side that reads the code out: the new contact (holder confirms), or the older person on a "lost access" link (contact confirms).
  const rows = await db
    .select({ id: t.id, holderId: t.holderId, holderName: t.holderName, box: t.confirmCodeHash })
    .from(t)
    .where(
      and(
        active,
        isNull(t.confirmedAt),
        or(and(eq(t.contactId, userId), eq(t.confirmBy, "holder")), and(eq(t.holderId, userId), eq(t.confirmBy, "contact"))),
      ),
    );
  return rows.filter((r) => r.box).map((r) => ({ id: r.id, holderId: r.holderId, holderName: r.holderName, code: decrypt(r.box!, codeAad(r.id)) }));
}

/** A confirmed, active connection either way round. Such a guest account took two people and a code to make. */
export async function hasConfirmedConnection(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: t.id })
    .from(t)
    .where(and(active, isNotNull(t.confirmedAt), or(eq(t.holderId, userId), eq(t.contactId, userId))))
    .limit(1);
  return Boolean(row);
}

export type PersonRow = { id: string; name: string; alertOnStop: boolean; acceptedAt: Date };

/** Everything the My people page shows for one person. Only their own rows. */
export async function myPeople(userId: string) {
  const trusted = await db
    .select({ id: t.id, name: t.contactName, alertOnStop: t.alertOnStop, acceptedAt: t.acceptedAt, confirmed: sql<boolean>`${t.confirmedAt} is not null`, confirmBy: t.confirmBy })
    .from(t)
    .where(and(eq(t.holderId, userId), active))
    .orderBy(asc(t.position), asc(t.createdAt));
  const helping = await db
    .select({ id: t.id, name: t.holderName, alertOnStop: t.alertOnStop, acceptedAt: t.acceptedAt, confirmed: sql<boolean>`${t.confirmedAt} is not null`, confirmBy: t.confirmBy })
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

/** The holder's confirmed people, in asking order. Nobody unconfirmed is ever asked or alerted. */
export async function contactsOf(holderId: string) {
  return db
    .select({ id: t.id, contactId: t.contactId, name: t.contactName, holderName: t.holderName, alertOnStop: t.alertOnStop })
    .from(t)
    .where(and(eq(t.holderId, holderId), active, isNotNull(t.confirmedAt)))
    .orderBy(asc(t.position), asc(t.createdAt));
}

/** For the checker: the signed-in person's people, names only. Empty when signed out. */
export async function askPeopleFor(userId: string | null | undefined) {
  if (!userId) return [];
  return (await contactsOf(userId)).map((p) => ({ id: p.id, name: p.name }));
}
