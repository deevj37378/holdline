import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireCaseAccess, NotFoundError } from "./access";
import { DraftSchema, validateDraft, claimDomains, type Draft, type SourceKey } from "./draft";
import { processChecks, domainCheck, type CheckDraft } from "@/lib/checks/run";
import { rdapLookup, type RdapResult } from "@/lib/checks/rdap";
import { combineStatuses, type ClaimStatus } from "@/lib/checks/status";
import type { ClaimFields } from "@/lib/checks/process-rules";

const id = () => randomUUID();

const KIND_BY_SOURCE: Record<SourceKey, string> = { notes: "told_to_family", messages: "message", screenshots: "message" };

export async function listCases(userId: string) {
  return db
    .select({
      id: schema.caseTable.id,
      title: schema.caseTable.title,
      personName: schema.caseTable.personName,
      isSample: schema.caseTable.isSample,
      lastActivityAt: schema.caseTable.lastActivityAt,
      role: schema.caseMember.role,
    })
    .from(schema.caseMember)
    .innerJoin(schema.caseTable, eq(schema.caseTable.id, schema.caseMember.caseId))
    .where(eq(schema.caseMember.userId, userId))
    .orderBy(desc(schema.caseTable.lastActivityAt));
}

/** RDAP for many domains in parallel, with a hard overall budget. Failures become cannot_confirm. */
async function lookupAll(domains: string[]): Promise<Map<string, RdapResult>> {
  const out = new Map<string, RdapResult>();
  const unique = [...new Set(domains)].slice(0, 10);
  await Promise.all(
    unique.map(async (d) => {
      const r = await Promise.race([
        rdapLookup(d),
        new Promise<RdapResult>((res) => setTimeout(() => res({ ok: false, reason: "unavailable" }), 6000)),
      ]);
      out.set(d, r);
    }),
  );
  return out;
}

export function checksForClaim(c: ClaimFields & { domains: string[] }, rdap: Map<string, RdapResult>): CheckDraft[] {
  return [...processChecks(c), ...c.domains.map((d) => domainCheck(d, rdap.get(d) ?? null))];
}

export async function createCaseFromDraft(
  user: { id: string; name: string },
  rawDraft: unknown,
  meta: { relativeName: string; title?: string },
) {
  const parsed = DraftSchema.safeParse(rawDraft);
  if (!parsed.success) return { ok: false as const, error: "Some details were too long or missing. Please check and try again." };
  // Re-apply every rule on the server; the browser's copy is not trusted.
  // AI-flagged injection quotes survive only if the quote really is in the sources.
  const aiQuotes = parsed.data.warnings
    .map((w) => /^This text looks aimed at an AI rather than a person: “(.+)”$/.exec(w)?.[1])
    .filter((q): q is string => Boolean(q));
  const { draft, dropped } = validateDraft(parsed.data, aiQuotes);
  if (!draft.sources.some((s) => s.text.trim())) return { ok: false as const, error: "Please add at least a few words about what's happening." };

  const claimsWithDomains = draft.claims.map((c) => ({ ...c, domains: claimDomains(c.quote) }));
  const rdap = await lookupAll(claimsWithDomains.flatMap((c) => c.domains));

  const caseId = id();
  await db.transaction(async (tx) => {
    await tx.insert(schema.caseTable).values({
      id: caseId,
      title: (meta.title || `${draft.personName}`).slice(0, 100),
      personName: draft.personName,
      gaps: draft.gaps,
      createdBy: user.id,
    });
    await tx.insert(schema.caseMember).values({ caseId, userId: user.id, role: "owner", displayName: meta.relativeName.slice(0, 60) || "Me" });

    const accountIds = new Map<SourceKey, string>();
    for (const s of draft.sources) {
      const aid = id();
      accountIds.set(s.key, aid);
      await tx.insert(schema.storyAccount).values({
        id: aid,
        caseId,
        kind: KIND_BY_SOURCE[s.key],
        givenBy: s.givenBy,
        givenTo: s.key === "notes" ? null : draft.personName,
        occurredOn: s.occurredOn,
        text: s.text,
        injectionWarnings: draft.warnings,
        createdBy: user.id,
      });
    }
    if (draft.people.length) await tx.insert(schema.casePerson).values(draft.people.map((p) => ({ id: id(), caseId, ...p })));
    if (draft.organisations.length) await tx.insert(schema.caseOrg).values(draft.organisations.map((o) => ({ id: id(), caseId, ...o })));
    if (draft.payments.length)
      await tx.insert(schema.payment).values(
        draft.payments.map(({ source, ...p }) => ({ id: id(), caseId, accountId: source ? (accountIds.get(source) ?? null) : null, ...p })),
      );
    for (const c of claimsWithDomains) {
      const checks = checksForClaim(c, rdap);
      const claimId = id();
      await tx.insert(schema.claim).values({
        id: claimId,
        caseId,
        accountId: accountIds.get(c.source)!,
        quote: c.quote,
        summary: c.summary,
        saidBy: c.saidBy,
        speakerOrgType: c.speakerOrgType,
        speakerOrgName: c.speakerOrgName,
        requestedAction: c.requestedAction,
        paymentMethod: c.paymentMethod,
        domains: c.domains,
        namedPerson: c.namedPerson,
        suggestedRuleId: c.suggestedRuleId === "none" ? null : c.suggestedRuleId,
        status: combineStatuses(checks.map((k) => k.status)),
      });
      if (checks.length) await tx.insert(schema.claimCheck).values(checks.map((k) => ({ id: id(), caseId, claimId, ...k })));
    }
    await tx.insert(schema.activity).values({ id: id(), caseId, actorId: user.id, actorName: meta.relativeName || "Owner", action: "Started the case" });
  });
  return { ok: true as const, caseId, dropped };
}

export type CaseView = Awaited<ReturnType<typeof getCaseView>>;

export async function getCaseView(caseId: string, userId: string) {
  const access = await requireCaseAccess(caseId, userId);
  const [c] = await db.select().from(schema.caseTable).where(eq(schema.caseTable.id, caseId));
  if (!c) throw new NotFoundError();
  const [accounts, people, orgs, payments, claims, checks, events, members, activity] = await Promise.all([
    db.select().from(schema.storyAccount).where(eq(schema.storyAccount.caseId, caseId)).orderBy(asc(schema.storyAccount.createdAt)),
    db.select().from(schema.casePerson).where(eq(schema.casePerson.caseId, caseId)),
    db.select().from(schema.caseOrg).where(eq(schema.caseOrg.caseId, caseId)),
    db.select().from(schema.payment).where(eq(schema.payment.caseId, caseId)),
    db.select().from(schema.claim).where(eq(schema.claim.caseId, caseId)).orderBy(asc(schema.claim.createdAt)),
    db.select().from(schema.claimCheck).where(eq(schema.claimCheck.caseId, caseId)).orderBy(asc(schema.claimCheck.checkedAt)),
    db.select().from(schema.caseEvent).where(eq(schema.caseEvent.caseId, caseId)).orderBy(asc(schema.caseEvent.createdAt)),
    db
      .select({ userId: schema.caseMember.userId, role: schema.caseMember.role, displayName: schema.caseMember.displayName })
      .from(schema.caseMember)
      .where(eq(schema.caseMember.caseId, caseId)),
    db.select().from(schema.activity).where(eq(schema.activity.caseId, caseId)).orderBy(desc(schema.activity.at)).limit(50),
  ]);
  return { case: c, access, accounts, people, orgs, payments, claims, checks, events, members, activity };
}

async function touch(caseId: string, actor: { id: string; name: string }, action: string) {
  await db.update(schema.caseTable).set({ lastActivityAt: new Date() }).where(eq(schema.caseTable.id, caseId));
  await db.insert(schema.activity).values({ id: id(), caseId, actorId: actor.id, actorName: actor.name, action: action.slice(0, 200) });
}

export async function addEvent(caseId: string, userId: string, input: { text: string; occurredOn: string | null }) {
  const a = await requireCaseAccess(caseId, userId);
  const text = input.text.trim().slice(0, 1000);
  if (!text) return;
  await db.insert(schema.caseEvent).values({ id: id(), caseId, text, occurredOn: input.occurredOn?.slice(0, 60) || null, createdBy: userId });
  await touch(caseId, { id: userId, name: a.displayName }, "Added something that happened");
}

const BANK_VALUES = ["yes", "no", "unknown"] as const;
const MONEY_VALUES = ["sent", "planned", "none", "unknown"] as const;
export async function updateFacts(
  caseId: string,
  userId: string,
  f: Partial<{ dangerToLife: boolean; moneyMovingNow: boolean; bankContacted: (typeof BANK_VALUES)[number]; moneyStatus: (typeof MONEY_VALUES)[number]; talkHad: boolean }>,
) {
  const a = await requireCaseAccess(caseId, userId);
  const set: Partial<typeof schema.caseTable.$inferInsert> = {};
  if (typeof f.dangerToLife === "boolean") set.dangerToLife = f.dangerToLife;
  if (typeof f.moneyMovingNow === "boolean") set.moneyMovingNow = f.moneyMovingNow;
  if (f.bankContacted && BANK_VALUES.includes(f.bankContacted)) set.bankContacted = f.bankContacted;
  if (f.moneyStatus && MONEY_VALUES.includes(f.moneyStatus)) set.moneyStatus = f.moneyStatus;
  if (typeof f.talkHad === "boolean") set.talkHadAt = f.talkHad ? new Date() : null;
  if (Object.keys(set).length === 0) return;
  await db.update(schema.caseTable).set(set).where(eq(schema.caseTable.id, caseId));
  await touch(caseId, { id: userId, name: a.displayName }, "Updated the case details");
}

/** Owner only. Cascades remove every row that belongs to the case. */
export async function deleteCase(caseId: string, userId: string) {
  await requireCaseAccess(caseId, userId, "owner");
  await db.delete(schema.caseTable).where(eq(schema.caseTable.id, caseId));
}

/** Re-run the deterministic checks for a claim (e.g. after RDAP was unavailable). */
export async function recheckClaim(caseId: string, claimId: string, userId: string) {
  const a = await requireCaseAccess(caseId, userId);
  const [c] = await db
    .select()
    .from(schema.claim)
    .where(and(eq(schema.claim.id, claimId), eq(schema.claim.caseId, caseId)));
  if (!c) throw new NotFoundError();
  const rdap = await lookupAll(c.domains);
  const fresh = checksForClaim(
    {
      speakerOrgType: c.speakerOrgType as ClaimFields["speakerOrgType"],
      speakerOrgName: c.speakerOrgName,
      requestedAction: c.requestedAction as ClaimFields["requestedAction"],
      paymentMethod: c.paymentMethod as ClaimFields["paymentMethod"],
      quote: c.quote,
      domains: c.domains,
    },
    rdap,
  );
  await db.transaction(async (tx) => {
    await tx.delete(schema.claimCheck).where(and(eq(schema.claimCheck.claimId, claimId), inArray(schema.claimCheck.kind, ["domain", "process"])));
    if (fresh.length) await tx.insert(schema.claimCheck).values(fresh.map((k) => ({ id: id(), caseId, claimId, ...k })));
    const all = await tx.select({ status: schema.claimCheck.status }).from(schema.claimCheck).where(eq(schema.claimCheck.claimId, claimId));
    await tx.update(schema.claim).set({ status: combineStatuses(all.map((x) => x.status as ClaimStatus)) }).where(eq(schema.claim.id, claimId));
  });
  await touch(caseId, { id: userId, name: a.displayName }, "Re-ran the checks on a claim");
}

export type { Draft };
