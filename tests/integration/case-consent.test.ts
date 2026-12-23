import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { answerCaseRequest, caseSeed, contactAsk, createCheckAsk, createIsItYou, holderAsk, requestCase, type AskPayload } from "@/lib/people/asks";
import { removeConnection } from "@/lib/people/repo";

const mk = (n: string) => ({ id: `test-cc-${n}-${randomUUID()}`, name: n });
const mum = mk("Mum");
const anna = mk("Anna");
const ben = mk("Ben");
const stranger = mk("Stranger");
const users = [mum, anna, ben, stranger];
const rows = { anna: randomUUID(), ben: randomUUID() };
const payload: AskPayload = {
  text: "Your parcel is held. Pay the 2.99 fee at royalmail-redeliver.example now",
  kind: "message",
  result: "check_first",
  heading: "Check another way first.",
  reasons: [{ text: "It asks for a payment.", quote: "Pay the 2.99 fee" }],
  action: { title: "Check another way", detail: "Use the official website." },
};
let askId = "";

beforeAll(async () => {
  await db.insert(schema.user).values(users.map((u) => ({ ...u, email: `${u.id}@example.com` })));
  const t = new Date(Date.now() - 60_000);
  await db.insert(schema.trustedContact).values([
    { id: rows.anna, holderId: mum.id, contactId: anna.id, holderName: "Mum", contactName: "Anna", acceptedAt: t, confirmedAt: t, position: 0 },
    { id: rows.ben, holderId: mum.id, contactId: ben.id, holderName: "Mum", contactName: "Ben", acceptedAt: t, confirmedAt: t, position: 1 },
  ]);
  const r = await createCheckAsk(mum.id, payload, "all");
  if (!r.ok) throw new Error("ask not created");
  askId = r.id;
});
afterAll(async () => {
  await db.delete(schema.user).where(inArray(schema.user.id, users.map((u) => u.id)));
});

describe("ask → case only after the older person agrees on their own account", () => {
  it("nothing is available to copy before agreement", async () => {
    expect(await caseSeed(askId, anna.id)).toBeNull();
    expect((await contactAsk(askId, anna.id))?.caseConsent).toBeNull();
  });

  it("a stranger can't ask, and asking twice records one request", async () => {
    expect((await requestCase(askId, stranger.id)).ok).toBe(false);
    expect((await requestCase(askId, anna.id)).ok).toBe(true);
    expect((await requestCase(askId, anna.id)).ok).toBe(true);
    const v = await holderAsk(askId, mum.id);
    expect(v?.caseRequests).toEqual([{ targetId: expect.any(String), name: "Anna", answer: null }]);
    expect((await contactAsk(askId, anna.id))?.caseConsent).toBe("asked");
    expect(await caseSeed(askId, anna.id)).toBeNull();
  });

  it("only the older person can answer; the contact can't agree for them", async () => {
    const targetId = (await holderAsk(askId, mum.id))!.caseRequests[0].targetId;
    expect(await answerCaseRequest(askId, anna.id, targetId, "yes")).toBe(false);
    expect(await answerCaseRequest(askId, stranger.id, targetId, "yes")).toBe(false);
    expect(await caseSeed(askId, anna.id)).toBeNull();
    // Ben never asked: his row can't be given a yes.
    const [benTarget] = await db.select({ id: schema.askTarget.id }).from(schema.askTarget).where(eq(schema.askTarget.contactRowId, rows.ben));
    expect(await answerCaseRequest(askId, mum.id, benTarget.id, "yes")).toBe(false);
    expect(await caseSeed(askId, ben.id)).toBeNull();

    expect(await answerCaseRequest(askId, mum.id, targetId, "no")).toBe(true);
    expect(await caseSeed(askId, anna.id)).toBeNull();
    expect((await contactAsk(askId, anna.id))?.caseConsent).toBe("no");

    expect(await answerCaseRequest(askId, mum.id, targetId, "yes")).toBe(true);
    const seed = await caseSeed(askId, anna.id);
    expect(seed?.holderName).toBe("Mum");
    expect(seed?.messages).toBe(payload.text);
    expect(seed?.notes).toContain("Check another way first.");
    // Ben still gets nothing: consent is per person.
    expect(await caseSeed(askId, ben.id)).toBeNull();
  });

  it("removing the person ends it", async () => {
    await removeConnection(rows.anna, mum.id);
    expect(await caseSeed(askId, anna.id)).toBeNull();
    expect((await requestCase(askId, anna.id)).ok).toBe(false);
  });

  it("an 'is it really you' ask can't become a case", async () => {
    const r = await createIsItYou(mum.id, rows.ben);
    if (!r.ok) throw new Error("not created");
    expect((await requestCase(r.id, ben.id)).ok).toBe(false);
  });
});
