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

describe("authorisation: rehearsals, links and stories", async () => {
  const { startRehearsal, getRehearsal, takeTurn, branchFrom, requestRewrite, finishRehearsal, listRehearsals } = await import("@/lib/rehearsal/repo");
  const { createLink, listLinks, revokeLink, peekLink, answerPeopleCheck, joinCircle } = await import("@/lib/share/repo");
  const { addAccount, addFact } = await import("@/lib/story/repo");
  const persona = { callsThem: "Mum", believes: [], toldToSay: [], fears: [] };
  let ownCase = "";
  let otherCase = "";
  let rid = "";

  beforeAll(async () => {
    const a = await createCaseFromDraft(sam, { ...draft, claims: [draft.claims[0]] }, { relativeName: "Sam" });
    const b = await createCaseFromDraft(mallory, { ...draft, claims: [] }, { relativeName: "M" });
    if (!a.ok || !b.ok) throw new Error();
    ownCase = a.caseId;
    otherCase = b.caseId;
    rid = await startRehearsal(ownCase, sam.id, { difficulty: "defensive", mode: "scripted", persona });
    await takeTurn(ownCase, rid, sam.id, null, { text: "You've been scammed", manualMoves: ["accuses"] });
  });
  afterAll(async () => {
    await db.delete(schema.caseTable).where(inArray(schema.caseTable.id, [ownCase, otherCase]));
  });

  it("another user can't read, act on, branch or rewrite a rehearsal", async () => {
    await expect(getRehearsal(ownCase, rid, mallory.id)).rejects.toMatchObject({ status: 404 });
    await expect(takeTurn(ownCase, rid, mallory.id, null, { text: "hi", manualMoves: [] })).rejects.toMatchObject({ status: 404 });
    await expect(branchFrom(ownCase, rid, 0, mallory.id)).rejects.toMatchObject({ status: 404 });
    await expect(requestRewrite(ownCase, rid, mallory.id, null)).rejects.toMatchObject({ status: 404 });
    await expect(finishRehearsal(ownCase, rid, mallory.id)).rejects.toMatchObject({ status: 404 });
    await expect(listRehearsals(ownCase, mallory.id)).rejects.toMatchObject({ status: 404 });
  });
  it("a rehearsal id can't be reached through another case the attacker owns", async () => {
    await expect(getRehearsal(otherCase, rid, mallory.id)).rejects.toMatchObject({ status: 404 });
    await expect(branchFrom(otherCase, rid, 0, mallory.id)).rejects.toMatchObject({ status: 404 });
  });
  it("the model can't set state: scripted turns use only the engine", async () => {
    const r = await getRehearsal(ownCase, rid, sam.id);
    expect(r.turns[0].stateAfter.defensiveness).toBeGreaterThan(50);
  });
  it("links: another user can't create, list or revoke", async () => {
    await expect(createLink(ownCase, mallory.id, { purpose: "people_check", recipientName: "Tom", question: "?" })).rejects.toMatchObject({ status: 404 });
    await expect(listLinks(ownCase, mallory.id)).rejects.toMatchObject({ status: 404 });
    const { linkId } = await createLink(ownCase, sam.id, { purpose: "people_check", recipientName: "Tom", question: "Are you in custody?" });
    await revokeLink(otherCase, linkId, mallory.id); // their own case: no effect on ours
    const still = (await listLinks(ownCase, sam.id)).find((l) => l.id === linkId);
    expect(still?.revokedAt).toBeNull();
  });
  it("a claim from another case can't be attached to a link", async () => {
    const claimId = (await getCaseView(ownCase, sam.id)).claims[0].id;
    await expect(createLink(otherCase, mallory.id, { purpose: "people_check", recipientName: "x", claimId })).rejects.toMatchObject({ status: 404 });
  });
  it("only owners can create helper invites", async () => {
    await db.insert(schema.caseMember).values({ caseId: ownCase, userId: upgraded.id, role: "helper", displayName: "H" });
    await expect(createLink(ownCase, upgraded.id, { purpose: "circle_invite", recipientName: "x" })).rejects.toMatchObject({ status: 404 });
  });
  it("links are single use, purpose-bound and revocable; opening one changes nothing", async () => {
    const claimId = (await getCaseView(ownCase, sam.id)).claims[0].id;
    const { token, linkId } = await createLink(ownCase, sam.id, { purpose: "people_check", recipientName: "Tom", question: "Did you call?", claimId });
    const peek1 = await peekLink(token);
    const peek2 = await peekLink(token);
    expect(peek1?.used).toBe(false);
    expect(peek2?.used).toBe(false); // GET is read-only
    expect(Object.keys(peek1!)).not.toContain("tokenHash");
    expect(await peekLink(token, "check_together")).toBeNull();
    expect((await joinCircle(token, mallory, "M")).ok).toBe(false); // wrong purpose
    expect((await answerPeopleCheck(token, "no")).ok).toBe(true);
    expect((await answerPeopleCheck(token, "yes")).ok).toBe(false); // single use
    const v = await getCaseView(ownCase, sam.id);
    const people = v.checks.find((k) => k.kind === "people")!;
    expect(people.status).toBe("contradicted");
    expect(people.whatWasChecked).toMatch(/link Sam sent/);
    const second = await createLink(ownCase, sam.id, { purpose: "people_check", recipientName: "Tom", question: "?" });
    await revokeLink(ownCase, second.linkId, sam.id);
    expect(await peekLink(second.token)).toBeNull();
    expect((await answerPeopleCheck(second.token, "yes")).ok).toBe(false);
    void linkId;
  });
  it("expired links do nothing", async () => {
    const { token, linkId } = await createLink(ownCase, sam.id, { purpose: "people_check", recipientName: "Tom", question: "?" });
    await db.update(schema.shareLink).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(schema.shareLink.id, linkId));
    expect(await peekLink(token)).toBeNull();
    expect((await answerPeopleCheck(token, "yes")).ok).toBe(false);
  });
  it("stories: another user can't add accounts or facts", async () => {
    await expect(addAccount(ownCase, mallory.id, { kind: "told_to_family", givenBy: "x", givenTo: null, occurredOn: null, text: "x" }, null)).rejects.toMatchObject({ status: 404 });
    const acc = (await getCaseView(ownCase, sam.id)).accounts[0];
    const r = await addFact(otherCase, mallory.id, { accountId: acc.id, field: "payee", value: "x", quote: "Mum says" });
    expect(r.ok).toBe(false);
  });
});

describe("authorisation: the family circle", async () => {
  const circle = await import("@/lib/circle/repo");
  let ownCase = "";
  let otherCase = "";
  let claimId = "";
  let otherClaimId = "";

  beforeAll(async () => {
    const a = await createCaseFromDraft(anna, { ...draft, claims: [draft.claims[0]] }, { relativeName: "Anna" });
    const b = await createCaseFromDraft(mallory, { ...draft, claims: [draft.claims[0]] }, { relativeName: "M" });
    if (!a.ok || !b.ok) throw new Error();
    ownCase = a.caseId;
    otherCase = b.caseId;
    claimId = (await getCaseView(ownCase, anna.id)).claims[0].id;
    otherClaimId = (await getCaseView(otherCase, mallory.id)).claims[0].id;
    await db.insert(schema.caseMember).values({ caseId: ownCase, userId: sam.id, role: "helper", displayName: "Sam" });
  });
  afterAll(async () => {
    await db.delete(schema.caseTable).where(inArray(schema.caseTable.id, [ownCase, otherCase]));
  });

  it("outsiders can't read the circle or add tasks, notes or calls", async () => {
    await expect(circle.circleView(ownCase, mallory.id)).rejects.toMatchObject({ status: 404 });
    await expect(circle.addTask(ownCase, mallory.id, { title: "x", kind: "other" })).rejects.toMatchObject({ status: 404 });
    await expect(circle.addNote(ownCase, mallory.id, "x", true)).rejects.toMatchObject({ status: 404 });
    await expect(circle.recordCall(ownCase, mallory.id, { claimId, caller: "x", number: "1", foundWhere: "x", whatWasSaid: "", result: "denied" })).rejects.toMatchObject({ status: 404 });
  });

  it("ids from another case can't be used: claims, tasks, assignees", async () => {
    await expect(circle.recordCall(ownCase, anna.id, { claimId: otherClaimId, caller: "x", number: "1", foundWhere: "x", whatWasSaid: "", result: "denied" })).rejects.toMatchObject({ status: 404 });
    await expect(circle.addTask(ownCase, anna.id, { title: "x", kind: "other", claimId: otherClaimId })).rejects.toMatchObject({ status: 404 });
    await expect(circle.addTask(ownCase, anna.id, { title: "x", kind: "other", assigneeUserId: mallory.id })).rejects.toMatchObject({ status: 404 });
    await circle.addTask(otherCase, mallory.id, { title: "theirs", kind: "other" });
    const theirTask = (await circle.circleView(otherCase, mallory.id)).tasks[0];
    await expect(circle.setTaskStatus(ownCase, anna.id, theirTask.id, "done")).rejects.toMatchObject({ status: 404 });
    await expect(circle.setMainTalker(ownCase, anna.id, mallory.id)).rejects.toMatchObject({ status: 404 });
  });

  it("helpers can't remove people; only authors change a note's sharing", async () => {
    await circle.removeMember(ownCase, sam.id, anna.id).catch(() => {});
    expect((await circle.circleView(ownCase, anna.id)).members.length).toBe(2);
    await circle.addNote(ownCase, anna.id, "Family only note", false);
    const n = (await circle.circleView(ownCase, anna.id)).notes[0];
    await expect(circle.setNoteShared(ownCase, sam.id, n.id, true)).rejects.toMatchObject({ status: 404 });
  });

  it("a phone check updates the claim status through code", async () => {
    const r = await circle.recordCall(ownCase, sam.id, { claimId, caller: "Sam", number: "0300 000 000", foundWhere: "back of the card", whatWasSaid: "They never ask that", result: "denied" });
    expect(r.ok).toBe(true);
    const v = await getCaseView(ownCase, anna.id);
    expect(v.claims[0].status).toBe("contradicted");
    expect(v.checks.some((k) => k.kind === "call" && k.status === "contradicted")).toBe(true);
    const bad = await circle.recordCall(ownCase, sam.id, { claimId, caller: "Sam", number: "", foundWhere: "", whatWasSaid: "", result: "denied" });
    expect(bad.ok).toBe(false);
  });
});

describe("removing a helper", async () => {
  const circle = await import("@/lib/circle/repo");
  const { createLink, peekLink } = await import("@/lib/share/repo");
  it("turns off their open links and clears what they held", async () => {
    const a = await createCaseFromDraft(anna, { ...draft, claims: [] }, { relativeName: "Anna" });
    if (!a.ok) throw new Error();
    await db.insert(schema.caseMember).values({ caseId: a.caseId, userId: sam.id, role: "helper", displayName: "Sam" });
    const { token } = await createLink(a.caseId, sam.id, { purpose: "check_together", recipientName: "Mum" });
    await circle.setMainTalker(a.caseId, anna.id, sam.id);
    await circle.addTask(a.caseId, anna.id, { title: "t", kind: "other", assigneeUserId: sam.id });
    await circle.removeMember(a.caseId, anna.id, sam.id);
    expect(await peekLink(token)).toBeNull();
    const v = await circle.circleView(a.caseId, anna.id);
    expect(v.case.mainTalkerUserId).toBeNull();
    expect(v.tasks[0].assigneeUserId).toBeNull();
    await expect(circle.circleView(a.caseId, sam.id)).rejects.toMatchObject({ status: 404 });
    await db.delete(schema.caseTable).where(eq(schema.caseTable.id, a.caseId));
  });
});

describe("90-day retention job", async () => {
  const { purgeExpired } = await import("@/lib/jobs/purge");
  it("deletes cases idle for 90 days and keeps recent ones", async () => {
    const old = await createCaseFromDraft(anna, { ...draft, claims: [] }, { relativeName: "Anna" });
    const fresh = await createCaseFromDraft(anna, { ...draft, claims: [] }, { relativeName: "Anna" });
    if (!old.ok || !fresh.ok) throw new Error();
    await db.update(schema.caseTable).set({ lastActivityAt: new Date(Date.now() - 91 * 86_400_000) }).where(eq(schema.caseTable.id, old.caseId));
    const r = await purgeExpired();
    expect(r.cases).toBeGreaterThanOrEqual(1);
    expect(await db.select().from(schema.caseTable).where(eq(schema.caseTable.id, old.caseId))).toHaveLength(0);
    expect(await db.select().from(schema.storyAccount).where(eq(schema.storyAccount.caseId, old.caseId))).toHaveLength(0);
    expect(await db.select().from(schema.caseTable).where(eq(schema.caseTable.id, fresh.caseId))).toHaveLength(1);
    await db.delete(schema.caseTable).where(eq(schema.caseTable.id, fresh.caseId));
  });
  it("sample copies go after 7 idle days; real cases don't", async () => {
    const sample = await createCaseFromDraft(anna, { ...draft, claims: [] }, { relativeName: "Anna" });
    const real = await createCaseFromDraft(anna, { ...draft, claims: [] }, { relativeName: "Anna" });
    if (!sample.ok || !real.ok) throw new Error();
    const eightDaysAgo = new Date(Date.now() - 8 * 86_400_000);
    await db.update(schema.caseTable).set({ isSample: true, lastActivityAt: eightDaysAgo }).where(eq(schema.caseTable.id, sample.caseId));
    await db.update(schema.caseTable).set({ lastActivityAt: eightDaysAgo }).where(eq(schema.caseTable.id, real.caseId));
    await purgeExpired();
    expect(await db.select().from(schema.caseTable).where(eq(schema.caseTable.id, sample.caseId))).toHaveLength(0);
    expect(await db.select().from(schema.caseTable).where(eq(schema.caseTable.id, real.caseId))).toHaveLength(1);
    await db.delete(schema.caseTable).where(eq(schema.caseTable.id, real.caseId));
  });
});
