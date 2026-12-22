import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireCaseAccess, NotFoundError } from "@/lib/cases/access";
import { combineStatuses, type ClaimStatus } from "@/lib/checks/status";
import { hashToken, looksLikeToken, newToken, LINK_DAYS } from "./token";
import { addAccountWithFacts } from "@/lib/story/repo";

const id = () => randomUUID();
export const PURPOSES = ["people_check", "check_together", "circle_invite"] as const;
export type Purpose = (typeof PURPOSES)[number];

export class LinkError extends Error {}

export async function createLink(
  caseId: string,
  userId: string,
  input: { purpose: Purpose; recipientName: string; question?: string; claimId?: string },
) {
  const a = await requireCaseAccess(caseId, userId);
  if (!PURPOSES.includes(input.purpose)) throw new LinkError("Unknown link type");
  if (input.purpose === "circle_invite" && a.role !== "owner") throw new NotFoundError();
  if (input.claimId) {
    const [c] = await db.select({ id: schema.claim.id }).from(schema.claim).where(and(eq(schema.claim.id, input.claimId), eq(schema.claim.caseId, caseId)));
    if (!c) throw new NotFoundError();
  }
  const { token, hash } = newToken();
  const linkId = id();
  await db.insert(schema.shareLink).values({
    id: linkId,
    caseId,
    purpose: input.purpose,
    tokenHash: hash,
    createdBy: userId,
    askerName: a.displayName.slice(0, 60),
    recipientName: input.recipientName.replace(/\u0000/g, "").trim().slice(0, 60) || "you",
    question: input.question?.replace(/\u0000/g, "").trim().slice(0, 300) || null,
    claimId: input.claimId ?? null,
    expiresAt: new Date(Date.now() + LINK_DAYS * 86_400_000),
  });
  await activity(caseId, userId, a.displayName, `Created a ${label(input.purpose)} link for ${input.recipientName.slice(0, 40)}`);
  return { token, linkId };
}

const label = (p: Purpose) => (p === "people_check" ? "question" : p === "check_together" ? "“check it together”" : "helper invite");

export type LinkState = "waiting" | "used" | "revoked" | "expired";

export async function listLinks(caseId: string, userId: string) {
  await requireCaseAccess(caseId, userId);
  const now = Date.now();
  const rows = await db
    .select({
      id: schema.shareLink.id,
      purpose: schema.shareLink.purpose,
      recipientName: schema.shareLink.recipientName,
      question: schema.shareLink.question,
      claimId: schema.shareLink.claimId,
      expiresAt: schema.shareLink.expiresAt,
      revokedAt: schema.shareLink.revokedAt,
      usedAt: schema.shareLink.usedAt,
      answer: schema.shareLink.answer,
      createdAt: schema.shareLink.createdAt,
    })
    .from(schema.shareLink)
    .where(eq(schema.shareLink.caseId, caseId))
    .orderBy(desc(schema.shareLink.createdAt));
  return rows.map((l) => ({
    ...l,
    state: (l.revokedAt ? "revoked" : l.usedAt ? "used" : l.expiresAt.getTime() <= now ? "expired" : "waiting") as LinkState,
  }));
}

export async function revokeLink(caseId: string, linkId: string, userId: string) {
  const a = await requireCaseAccess(caseId, userId);
  const r = await db
    .update(schema.shareLink)
    .set({ revokedAt: new Date() })
    .where(and(eq(schema.shareLink.id, linkId), eq(schema.shareLink.caseId, caseId), isNull(schema.shareLink.revokedAt)))
    .returning({ id: schema.shareLink.id });
  if (!r.length) return;
  await activity(caseId, userId, a.displayName, "Turned off a link");
}

/**
 * Read-only lookup for the GET page. Returns only what the page may show:
 * who is asking, the recipient's name and the question. Never case details.
 */
export async function peekLink(token: unknown, purpose?: Purpose) {
  if (!looksLikeToken(token)) return null;
  const [l] = await db
    .select()
    .from(schema.shareLink)
    .where(and(eq(schema.shareLink.tokenHash, hashToken(token)), isNull(schema.shareLink.revokedAt), gt(schema.shareLink.expiresAt, new Date())));
  if (!l || (purpose && l.purpose !== purpose)) return null;
  return {
    linkId: l.id,
    caseId: l.caseId,
    purpose: l.purpose as Purpose,
    askerName: l.askerName,
    recipientName: l.recipientName,
    question: l.question,
    used: Boolean(l.usedAt),
    answer: l.answer,
  };
}

/** Atomically claim a single-use link. Returns the row, or null if it was already used, revoked or expired. */
async function consume(token: unknown, purpose: Purpose, answer: string) {
  if (!looksLikeToken(token)) return null;
  const [l] = await db
    .update(schema.shareLink)
    .set({ usedAt: new Date(), answer })
    .where(
      and(
        eq(schema.shareLink.tokenHash, hashToken(token)),
        eq(schema.shareLink.purpose, purpose),
        isNull(schema.shareLink.revokedAt),
        isNull(schema.shareLink.usedAt),
        gt(schema.shareLink.expiresAt, new Date()),
      ),
    )
    .returning();
  return l ?? null;
}

const PEOPLE_ANSWERS = { yes: "supported", no: "contradicted", call_me: "cannot_confirm" } as const;

/** A named person answers one plain question. Recorded as "answered through a link", because a link doesn't prove identity. */
export async function answerPeopleCheck(token: unknown, answer: string) {
  if (!(answer in PEOPLE_ANSWERS)) throw new LinkError("Unknown answer");
  const l = await consume(token, "people_check", answer);
  if (!l) return { ok: false as const };
  const status = PEOPLE_ANSWERS[answer as keyof typeof PEOPLE_ANSWERS];
  if (l.claimId) {
    await db.transaction(async (tx) => {
      await tx.insert(schema.claimCheck).values({
        id: id(),
        caseId: l.caseId,
        claimId: l.claimId!,
        kind: "people",
        status,
        summary:
          answer === "yes"
            ? `${l.recipientName} answered “Yes, that's true” to: “${l.question}”`
            : answer === "no"
              ? `${l.recipientName} answered “No, that's not true” to: “${l.question}”`
              : `${l.recipientName} asked for a call about: “${l.question}”`,
        whatWasChecked: `Answered through a link ${l.askerName} sent to ${l.recipientName}.`,
        cannotProve: "Who pressed the button. A link doesn't prove identity, so confirm by phone if it matters.",
        sourceUrl: null,
        sourceTitle: null,
        details: { linkId: l.id, answer },
      });
      const all = await tx.select({ status: schema.claimCheck.status }).from(schema.claimCheck).where(eq(schema.claimCheck.claimId, l.claimId!));
      await tx.update(schema.claim).set({ status: combineStatuses(all.map((x) => x.status as ClaimStatus)) }).where(eq(schema.claim.id, l.claimId!));
    });
  }
  await activity(l.caseId, null, l.recipientName, answer === "call_me" ? "Asked for a call (through a link)" : "Answered a question (through a link)");
  return { ok: true as const };
}

/**
 * "Check it together" result. Nothing is stored unless the person chooses to share.
 * - shared: their answers join the timeline as their own account, and the story-change check runs
 * - call_only: only the fact that they'd like a call is recorded
 */
export async function submitCheckTogether(token: unknown, choice: "shared" | "call_only", answers: { q: string; a: string }[]) {
  const l = await consume(token, "check_together", choice);
  if (!l) return { ok: false as const };
  if (choice === "shared") {
    const text = answers
      .filter((x) => x.a.trim())
      .slice(0, 6)
      .map((x) => `${x.q.slice(0, 200)}\n${x.a.replace(/\u0000/g, "").slice(0, 2000)}`)
      .join("\n\n");
    if (text) await addAccountWithFacts(l.caseId, { kind: "shared_by_person", givenBy: l.recipientName, givenTo: l.askerName, occurredOn: null, text, createdBy: l.createdBy }, null);
    await activity(l.caseId, null, l.recipientName, "Shared their answers from “Check it together”");
  } else {
    await activity(l.caseId, null, l.recipientName, "Would like a call (from “Check it together”)");
  }
  return { ok: true as const };
}

export async function joinCircle(token: unknown, user: { id: string }, displayName: string) {
  const peek = await peekLink(token, "circle_invite");
  if (!peek || peek.used) return { ok: false as const };
  const existing = await db
    .select()
    .from(schema.caseMember)
    .where(and(eq(schema.caseMember.caseId, peek.caseId), eq(schema.caseMember.userId, user.id)));
  if (existing.length) return { ok: true as const, caseId: peek.caseId };
  const l = await consume(token, "circle_invite", "joined");
  if (!l) return { ok: false as const };
  await db.insert(schema.caseMember).values({ caseId: l.caseId, userId: user.id, role: "helper", displayName: displayName.replace(/\u0000/g, "").trim().slice(0, 60) || "Helper" });
  await activity(l.caseId, user.id, displayName || "Helper", "Joined as a helper");
  return { ok: true as const, caseId: l.caseId };
}

/** Shared notes only: what the person may see if they open a link. */
export async function sharedNotes(caseId: string) {
  return db
    .select({ authorName: schema.note.authorName, text: schema.note.text, createdAt: schema.note.createdAt })
    .from(schema.note)
    .where(and(eq(schema.note.caseId, caseId), eq(schema.note.shared, true)))
    .orderBy(desc(schema.note.createdAt))
    .limit(10);
}

async function activity(caseId: string, actorId: string | null, actorName: string, action: string) {
  await db.insert(schema.activity).values({ id: id(), caseId, actorId, actorName: actorName.slice(0, 60), action: action.slice(0, 200) });
  await db.update(schema.caseTable).set({ lastActivityAt: new Date() }).where(eq(schema.caseTable.id, caseId));
}
