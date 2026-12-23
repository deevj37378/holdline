import "server-only";
import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireCaseAccess } from "@/lib/cases/access";
import { quoteExists } from "@/lib/text/quote";
import { detectInjection } from "@/lib/text/injection";
import { extractFacts } from "@/lib/ai/facts";
import { FACT_FIELDS, findDifferences, type Fact, type FactField } from "./compare";

const id = () => randomUUID();

type NewAccount = { kind: "told_to_family" | "message" | "shared_by_person" | "note"; givenBy: string; givenTo: string | null; occurredOn: string | null; text: string; createdBy: string };

/**
 * Add an account to the timeline. If an AI context is given and the AI is
 * available, facts are extracted (quotes verified in code); otherwise the
 * family can add facts by hand.
 */
export async function addAccountWithFacts(caseId: string, a: NewAccount, ai: { userId: string; ip: string | null } | null) {
  const text = a.text.replace(/\u0000/g, "").slice(0, 20_000);
  const accountId = id();
  await db.insert(schema.storyAccount).values({
    id: accountId,
    caseId,
    kind: a.kind,
    givenBy: a.givenBy.slice(0, 80),
    givenTo: a.givenTo?.slice(0, 80) ?? null,
    occurredOn: a.occurredOn?.slice(0, 60) ?? null,
    text,
    injectionWarnings: detectInjection(text).map((f) => `The text ${f}. Genuine messages don't talk to AI tools.`),
    createdBy: a.createdBy,
  });
  let aiMessage: string | null = null;
  if (ai) {
    const r = await extractFacts({ userId: ai.userId, ip: ai.ip, content: "private", text });
    if (r.ok) {
      const facts = r.data.facts.filter((f) => f.quote.length >= 2 && quoteExists(f.quote, text)).slice(0, 12);
      if (facts.length)
        await db.insert(schema.accountFact).values(facts.map((f) => ({ id: id(), caseId, accountId, field: f.field, value: f.value.slice(0, 200), quote: f.quote.slice(0, 500) })));
    } else aiMessage = r.message;
  }
  return { accountId, aiMessage };
}

export async function addAccount(caseId: string, userId: string, input: Omit<NewAccount, "createdBy">, ai: { ip: string | null } | null) {
  const a = await requireCaseAccess(caseId, userId);
  const r = await addAccountWithFacts(caseId, { ...input, createdBy: userId }, ai ? { userId, ip: ai.ip } : null);
  await db.insert(schema.activity).values({ id: id(), caseId, actorId: userId, actorName: a.displayName, action: `Added an account from ${input.givenBy.slice(0, 40)}` });
  await db.update(schema.caseTable).set({ lastActivityAt: new Date() }).where(eq(schema.caseTable.id, caseId));
  return r;
}

export async function addFact(caseId: string, userId: string, input: { accountId: string; field: string; value: string; quote: string }) {
  await requireCaseAccess(caseId, userId);
  if (!(FACT_FIELDS as readonly string[]).includes(input.field)) return { ok: false as const, error: "Pick what kind of detail this is." };
  const [acc] = await db.select().from(schema.storyAccount).where(eq(schema.storyAccount.id, input.accountId));
  if (!acc || acc.caseId !== caseId) return { ok: false as const, error: "That account isn't in this case." };
  if (!quoteExists(input.quote, acc.text)) return { ok: false as const, error: "Those exact words aren't in that account. Copy them exactly." };
  await db.insert(schema.accountFact).values({ id: id(), caseId, accountId: acc.id, field: input.field, value: input.value.trim().slice(0, 200) || input.quote.slice(0, 200), quote: input.quote.slice(0, 500) });
  return { ok: true as const };
}

/** Facts for a case, including ones derived in code from payments and claims. */
export async function caseFacts(caseId: string): Promise<Fact[]> {
  const [stored, payments, claims] = await Promise.all([
    db.select().from(schema.accountFact).where(eq(schema.accountFact.caseId, caseId)),
    db.select().from(schema.payment).where(eq(schema.payment.caseId, caseId)),
    db.select().from(schema.claim).where(eq(schema.claim.caseId, caseId)).orderBy(asc(schema.claim.createdAt)),
  ]);
  const facts: Fact[] = stored.map((f) => ({ accountId: f.accountId, field: f.field as FactField, value: f.value, quote: f.quote }));
  // A detail someone entered by hand for an account wins over one derived from a payment or claim.
  const handEntered = new Set(facts.map((f) => `${f.accountId}:${f.field}`));
  const push = (f: Fact) => {
    if (!handEntered.has(`${f.accountId}:${f.field}`)) facts.push(f);
  };
  for (const p of payments) {
    if (!p.accountId || !p.quote) continue;
    if (p.payee) push({ accountId: p.accountId, field: "payee", value: p.payee, quote: p.quote });
    if (p.amount) push({ accountId: p.accountId, field: "amount", value: `${p.amount} ${p.currency ?? ""}`.trim(), quote: p.quote });
    if (p.reason) push({ accountId: p.accountId, field: "reason", value: p.reason, quote: p.quote });
  }
  for (const c of claims) {
    if (c.speakerOrgName) push({ accountId: c.accountId, field: "organisation", value: c.speakerOrgName, quote: c.quote });
    if (c.requestedAction === "keep_secret") push({ accountId: c.accountId, field: "secrecy_asked_by", value: c.saidBy, quote: c.quote });
  }
  return facts;
}

export async function caseDifferences(caseId: string) {
  return findDifferences(await caseFacts(caseId));
}
