import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { addEvent, createCaseFromDraft, deleteCase, getCaseView, listCases, recheckClaim, updateFacts } from "@/lib/cases/repo";
import { requireCaseAccess } from "@/lib/cases/access";
import { transferGuestData } from "@/lib/guest";
import type { Draft } from "@/lib/cases/draft";

const anna = { id: `test-anna-${randomUUID()}`, name: "Anna" };
const mallory = { id: `test-mallory-${randomUUID()}`, name: "Mallory" };
const sam = { id: `test-sam-${randomUUID()}`, name: "Sam" };
const upgraded = { id: `test-upgraded-${randomUUID()}`, name: "Anna2" };
const users = [anna, mallory, sam, upgraded];

const draft: Draft = {
  personName: "Margaret",
  sources: [
    { key: "notes", givenBy: "Anna", occurredOn: null, text: "Mum says the bank told her to move her savings to a safe account." },
    { key: "messages", givenBy: "Caller", occurredOn: null, text: "Northbank Fraud Team: your savings are at risk. Move them to a safe account today. Log in at northbank-secure.example" },
  ],
  people: [{ name: "Margaret", role: "person_at_risk", description: null }],
  organisations: [{ name: "Northbank", orgType: "bank" }],
  payments: [{ status: "made", amount: "4,000", currency: "GBP", payee: "Safe account", method: "bank_transfer", date: null, reason: null, quote: "Move them to a safe account today", source: "messages" }],
  claims: [
    {
      quote: "Move them to a safe account today",
      source: "messages",
      summary: "The caller asked her to move savings to a safe account.",
      saidBy: "Caller claiming to be Northbank",
      speakerOrgType: "bank",
      speakerOrgName: "Northbank",
      requestedAction: "move_money_to_protect",
      paymentMethod: "bank_transfer",
      namedPerson: null,
      suggestedRuleId: "safe-account",
    },
    {
      quote: "Log in at northbank-secure.example",
      source: "messages",
      summary: "Gave a website to log in.",
      saidBy: "Caller claiming to be Northbank",
      speakerOrgType: "bank",
      speakerOrgName: "Northbank",
      requestedAction: "none",
      paymentMethod: "unknown",
      namedPerson: null,
      suggestedRuleId: "none",
    },
    {
      quote: "This quote is invented and not in any source",
      source: "messages",
      summary: "Invented",
      saidBy: "x",
      speakerOrgType: "bank",
      speakerOrgName: null,
      requestedAction: "move_money_to_protect",
      paymentMethod: "bank_transfer",
      namedPerson: null,
      suggestedRuleId: "safe-account",
    },
  ],
  gaps: ["Has the bank been told?"],
  warnings: [],
};

let caseId = "";

beforeAll(async () => {
  await db.insert(schema.user).values(users.map((u) => ({ id: u.id, name: u.name, email: `${u.id}@example.com` })));
  const r = await createCaseFromDraft(anna, draft, { relativeName: "Anna" });
  if (!r.ok) throw new Error(r.error);
  caseId = r.caseId;
});

afterAll(async () => {
  await db.delete(schema.caseTable).where(eq(schema.caseTable.createdBy, upgraded.id));
  await db.delete(schema.caseTable).where(eq(schema.caseTable.createdBy, anna.id));
  await db.delete(schema.user).where(inArray(schema.user.id, users.map((u) => u.id)));
});

describe("case creation applies our rules on the server", () => {
  it("drops claims whose quote isn't in the source and runs deterministic checks", async () => {
    const v = await getCaseView(caseId, anna.id);
    expect(v.claims).toHaveLength(2);
    const safe = v.claims.find((c) => c.quote.includes("safe account"))!;
    expect(safe.status).toBe("contradicted");
    const site = v.claims.find((c) => c.quote.includes("northbank-secure"))!;
    expect(site.domains).toEqual(["northbank-secure.example"]);
    expect(site.status).toBe("contradicted"); // look-alike of the (fictional) official domain
    expect(v.checks.every((k) => ["contradicted", "supported", "cannot_confirm", "not_checked"].includes(k.status))).toBe(true);
  });
});

describe("authorisation: another user cannot reach the case", () => {
  it("read is refused with not-found", async () => {
    await expect(getCaseView(caseId, mallory.id)).rejects.toMatchObject({ status: 404 });
  });
  it("writes are refused", async () => {
    await expect(addEvent(caseId, mallory.id, { text: "x", occurredOn: null })).rejects.toMatchObject({ status: 404 });
    await expect(updateFacts(caseId, mallory.id, { bankContacted: "yes" })).rejects.toMatchObject({ status: 404 });
    const claimId = (await getCaseView(caseId, anna.id)).claims[0].id;
    await expect(recheckClaim(caseId, claimId, mallory.id)).rejects.toMatchObject({ status: 404 });
    await expect(deleteCase(caseId, mallory.id)).rejects.toMatchObject({ status: 404 });
  });
  it("the case doesn't appear in their list", async () => {
    expect(await listCases(mallory.id)).toHaveLength(0);
    expect((await listCases(anna.id)).map((c) => c.id)).toContain(caseId);
  });
  it("a claim id from this case can't be used through another case", async () => {
    const other = await createCaseFromDraft(mallory, { ...draft, claims: [] }, { relativeName: "M" });
    if (!other.ok) throw new Error();
    const claimId = (await getCaseView(caseId, anna.id)).claims[0].id;
    await expect(recheckClaim(other.caseId, claimId, mallory.id)).rejects.toMatchObject({ status: 404 });
    await deleteCase(other.caseId, mallory.id);
  });
  it("helpers can read but not delete", async () => {
    await db.insert(schema.caseMember).values({ caseId, userId: sam.id, role: "helper", displayName: "Sam" });
    await expect(getCaseView(caseId, sam.id)).resolves.toBeTruthy();
    await expect(deleteCase(caseId, sam.id)).rejects.toMatchObject({ status: 404 });
    await expect(requireCaseAccess(caseId, sam.id, "owner")).rejects.toMatchObject({ status: 404 });
  });
});

describe("guest upgrade keeps the case", () => {
  it("moves ownership to the new account", async () => {
    await transferGuestData(anna.id, upgraded.id);
    const v = await getCaseView(caseId, upgraded.id);
    expect(v.access.role).toBe("owner");
    await expect(getCaseView(caseId, anna.id)).rejects.toMatchObject({ status: 404 });
  });
});

describe("deleting a case deletes everything in it", () => {
  it("removes claims, checks, accounts and payments", async () => {
    await deleteCase(caseId, upgraded.id);
    for (const t of [schema.claim, schema.claimCheck, schema.storyAccount, schema.payment, schema.caseMember, schema.activity]) {
      const rows = await db.select().from(t).where(eq(t.caseId, caseId));
      expect(rows).toHaveLength(0);
    }
  });
});
