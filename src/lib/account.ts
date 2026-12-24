import "server-only";
import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { pushToUser } from "@/lib/push/send";
import { holderAsk } from "@/lib/people/asks";
import { getCaseView } from "@/lib/cases/repo";
import { getProtect } from "@/lib/protect/repo";

const s = schema;

/** "That iPhone · Safari": enough to recognise a device, nothing more. */
export function deviceName(ua: string | null): string {
  if (!ua) return "A device";
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android phone" : /Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows computer" : /Linux/.test(ua) ? "Linux computer" : "A device";
  const br = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  return br ? `${os} · ${br}` : os;
}

export async function accountOverview(userId: string, currentSessionId: string) {
  const [history, sessions, devices, trusted, helping] = await Promise.all([
    db.select({ kind: s.checkHistory.kind, result: s.checkHistory.result, at: s.checkHistory.createdAt }).from(s.checkHistory).where(eq(s.checkHistory.userId, userId)).orderBy(desc(s.checkHistory.createdAt)).limit(100),
    db.select({ id: s.session.id, ua: s.session.userAgent, at: s.session.updatedAt }).from(s.session).where(eq(s.session.userId, userId)).orderBy(desc(s.session.updatedAt)),
    db.select({ at: s.pushSubscription.createdAt }).from(s.pushSubscription).where(eq(s.pushSubscription.userId, userId)),
    db.select({ name: s.trustedContact.contactName, alertOnStop: s.trustedContact.alertOnStop }).from(s.trustedContact).where(and(eq(s.trustedContact.holderId, userId), isNull(s.trustedContact.removedAt))),
    db.select({ name: s.trustedContact.holderName }).from(s.trustedContact).where(and(eq(s.trustedContact.contactId, userId), isNull(s.trustedContact.removedAt))),
  ]);
  const protect = await getProtect(userId);
  return {
    history,
    sessions: sessions.map((x) => ({ name: deviceName(x.ua), at: x.at, current: x.id === currentSessionId })),
    alertDevices: devices.length,
    trusted,
    helping,
    protectShared: Boolean(protect?.shared),
  };
}

export async function signOutEverywhere(userId: string) {
  const r = await db.delete(s.session).where(eq(s.session.userId, userId)).returning({ id: s.session.id });
  return r.length;
}

/** Everything HoldLine holds about this person, readable. Other people's private details aren't included. */
export async function exportData(userId: string) {
  const [u] = await db.select({ name: s.user.name, email: s.user.email, createdAt: s.user.createdAt, isAnonymous: s.user.isAnonymous }).from(s.user).where(eq(s.user.id, userId));
  const memberships = await db.select({ caseId: s.caseMember.caseId }).from(s.caseMember).where(eq(s.caseMember.userId, userId));
  const cases = [];
  for (const m of memberships) {
    const v = await getCaseView(m.caseId, userId).catch(() => null);
    if (v) cases.push({ case: v.case, accounts: v.accounts, payments: v.payments, claims: v.claims, events: v.events });
  }
  const asks = [];
  for (const a of await db.select({ id: s.ask.id }).from(s.ask).where(eq(s.ask.holderId, userId))) asks.push(await holderAsk(a.id, userId));
  const answered = await db
    .select({ askId: s.askTarget.askId, answer: s.askTarget.answer, answeredAt: s.askTarget.answeredAt, from: s.trustedContact.holderName })
    .from(s.askTarget)
    .innerJoin(s.trustedContact, eq(s.trustedContact.id, s.askTarget.contactRowId))
    .where(eq(s.trustedContact.contactId, userId));
  return {
    exportedAt: new Date().toISOString(),
    you: u ? { name: u.name, email: u.isAnonymous ? null : u.email, since: u.createdAt } : null,
    checkHistory: await db.select({ kind: s.checkHistory.kind, result: s.checkHistory.result, at: s.checkHistory.createdAt }).from(s.checkHistory).where(eq(s.checkHistory.userId, userId)),
    myPeople: await db
      .select({ name: s.trustedContact.contactName, confirmed: s.trustedContact.confirmedAt, removed: s.trustedContact.removedAt, toldOnStop: s.trustedContact.alertOnStop })
      .from(s.trustedContact)
      .where(eq(s.trustedContact.holderId, userId)),
    peopleIHelp: await db.select({ name: s.trustedContact.holderName, confirmed: s.trustedContact.confirmedAt, removed: s.trustedContact.removedAt }).from(s.trustedContact).where(eq(s.trustedContact.contactId, userId)),
    asksISent: asks.filter(Boolean),
    answersIGave: answered,
    protectMe: (await getProtect(userId)) ?? null,
    reminders: await db.select({ dueAt: s.reminder.dueAt, sentAt: s.reminder.sentAt }).from(s.reminder).where(eq(s.reminder.userId, userId)),
    forwardedEmails: await db
      .select({ result: s.emailCheck.result, reasons: s.emailCheck.reasons, meant: s.emailCheck.meant, at: s.emailCheck.createdAt })
      .from(s.emailCheck)
      .where(eq(s.emailCheck.userId, userId)),
    forwardingAddress: (await db.select({ token: s.emailAddress.token }).from(s.emailAddress).where(eq(s.emailAddress.userId, userId))).length > 0,
    alertDevices: (await db.select({ at: s.pushSubscription.createdAt }).from(s.pushSubscription).where(eq(s.pushSubscription.userId, userId))).length,
    cases,
    notIncluded: "Messages and emails you checked were never saved, so they aren't here.",
  };
}

/**
 * Deletes the account and everything that belongs to it. Cases they own are deleted with all their content.
 * In someone else's case, their notes are deleted and the rest stays with that case, without their name.
 * Everyone they were connected with is told the connection ended (their name only).
 */
export async function deleteAccount(userId: string) {
  const conns = await db
    .select({ holderId: s.trustedContact.holderId, contactId: s.trustedContact.contactId, holderName: s.trustedContact.holderName, contactName: s.trustedContact.contactName })
    .from(s.trustedContact)
    .where(and(or(eq(s.trustedContact.holderId, userId), eq(s.trustedContact.contactId, userId)), isNull(s.trustedContact.removedAt)));

  const owned = await db.select({ id: s.caseMember.caseId }).from(s.caseMember).where(and(eq(s.caseMember.userId, userId), eq(s.caseMember.role, "owner")));
  const ownedIds = owned.map((o) => o.id);
  await db.transaction(async (tx) => {
    if (ownedIds.length) await tx.delete(s.caseTable).where(inArray(s.caseTable.id, ownedIds));
    await tx.delete(s.caseTable).where(eq(s.caseTable.createdBy, userId));
    await tx.delete(s.note).where(eq(s.note.authorId, userId));
    await tx.update(s.activity).set({ actorId: null, actorName: "Someone who has left" }).where(eq(s.activity.actorId, userId));
    await tx.update(s.task).set({ assigneeUserId: null }).where(eq(s.task.assigneeUserId, userId));
    // What they added to someone else's case stays there, but not their ID; links they made stop working.
    const LEFT = "left";
    await tx.update(s.shareLink).set({ revokedAt: new Date() }).where(and(eq(s.shareLink.createdBy, userId), isNull(s.shareLink.revokedAt)));
    await tx.update(s.shareLink).set({ createdBy: LEFT }).where(eq(s.shareLink.createdBy, userId));
    await tx.update(s.storyAccount).set({ createdBy: LEFT }).where(eq(s.storyAccount.createdBy, userId));
    await tx.update(s.caseEvent).set({ createdBy: LEFT }).where(eq(s.caseEvent.createdBy, userId));
    await tx.update(s.rehearsal).set({ createdBy: LEFT }).where(eq(s.rehearsal.createdBy, userId));
    await tx.update(s.task).set({ createdBy: LEFT }).where(eq(s.task.createdBy, userId));
    await tx.update(s.caseTable).set({ mainTalkerUserId: null }).where(eq(s.caseTable.mainTalkerUserId, userId));
    await tx.delete(s.peopleInvite).where(eq(s.peopleInvite.createdBy, userId));
    // An invitation someone else sent, that this person accepted: it stays the sender's, without this person's ID.
    await tx.update(s.peopleInvite).set({ usedBy: null }).where(eq(s.peopleInvite.usedBy, userId));
    await tx.delete(s.user).where(eq(s.user.id, userId));
  });

  // After the data is gone: tell each connected person, by name only.
  await Promise.all(
    conns.map((c) => {
      const other = c.holderId === userId ? c.contactId : c.holderId;
      const leaverName = c.holderId === userId ? c.holderName : c.contactName;
      return pushToUser(other, { title: "HoldLine", body: `${leaverName} is no longer connected with you on HoldLine`, url: "/people", tag: "connection-ended" }).catch(() => null);
    }),
  );
  return { cases: ownedIds.length, connections: conns.length };
}
