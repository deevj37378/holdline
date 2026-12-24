import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { acceptInvite, confirmContact, contactsOf, createInvite, createLostAccessInvite, myPeople, pendingCodesFor, peekInvite, removeConnection, revokeInvite, setAlertOnStop } from "@/lib/people/repo";
import { advance, nextStepIn, callMe, answerAsk, contactAsk, createCheckAsk, createIsItYou, deleteAsk, holderAsk, type AskPayload } from "@/lib/people/asks";

const mk = (n: string) => ({ id: `test-${n}-${randomUUID()}`, name: n });
const mum = mk("Mum");
const anna = mk("Anna");
const ben = mk("Ben");
const cara = mk("Cara");
const dev = mk("Dev");
const mallory = mk("Mallory");
const mumNew = mk("MumNewPhone");
const users = [mum, anna, ben, cara, dev, mallory, mumNew];

const SECRET = "Your parcel is held. Pay the 2.99 fee at royalmail-redeliver.example now";
const payload: AskPayload = {
  text: SECRET,
  kind: "message",
  result: "check_first",
  heading: "Check another way first.",
  reasons: [{ text: "It asks for a payment.", quote: "Pay the 2.99 fee" }],
  action: { title: "Check another way", detail: "Use the official website." },
};

beforeAll(async () => {
  await db.insert(schema.user).values(users.map((u) => ({ id: u.id, name: u.name, email: `${u.id}@example.com` })));
});
afterAll(async () => {
  await db.delete(schema.user).where(
    inArray(
      schema.user.id,
      users.map((u) => u.id),
    ),
  );
});

describe("invitations", () => {
  it("a relative's invitation does nothing until the older person accepts it on their own account", async () => {
    const inv = await createInvite(anna.id, "holder_invite", "Anna", "Mum");
    expect(inv.ok).toBe(true);
    if (!inv.ok) return;
    expect((await myPeople(mum.id)).trusted).toHaveLength(0);
    // Opening the link changes nothing.
    expect((await peekInvite(inv.token)).state).toBe("ok");
    expect((await peekInvite(inv.token)).state).toBe("ok");
    // The relative can't accept it for them.
    expect((await acceptInvite(inv.token, anna.id)).ok).toBe(false);
    const r = await acceptInvite(inv.token, mum.id);
    // Accepted by the older person, but not trusted yet: someone pretending to be family could have sent it.
    expect(r).toEqual({ ok: true, role: "holder", code: null });
    let mine = await myPeople(mum.id);
    expect(mine.trusted.map((p) => [p.name, p.confirmed])).toEqual([["Anna", false]]);
    // Mum calls Anna on the number she already has; Anna reads the code on her screen; Mum types it.
    const [shown] = await pendingCodesFor(anna.id);
    expect(shown.code).toMatch(/^\d{6}$/);
    expect(await pendingCodesFor(mum.id)).toEqual([]);
    expect((await confirmContact(shown.id, anna.id, shown.code)).ok).toBe(false); // only Mum can confirm
    expect((await confirmContact(shown.id, mum.id, shown.code)).ok).toBe(true);
    mine = await myPeople(mum.id);
    expect(mine.trusted.map((p) => [p.name, p.confirmed])).toEqual([["Anna", true]]);
    expect((await myPeople(anna.id)).helping.map((p) => p.name)).toEqual(["Mum"]);
    // Used once.
    expect((await acceptInvite(inv.token, mallory.id)).ok).toBe(false);
    expect((await peekInvite(inv.token)).state).toBe("used");
  });

  it("someone the older person invited isn't asked anything until the older person types their code", async () => {
    const inv = await createInvite(mum.id, "contact_invite", "Mum", "Ben");
    if (!inv.ok) throw new Error("invite failed");
    const r = await acceptInvite(inv.token, ben.id);
    if (!r.ok || !r.code) throw new Error("accept failed");
    expect(r.code).toMatch(/^\d{6}$/);
    expect((await contactsOf(mum.id)).map((p) => p.name)).toEqual(["Anna"]);
    const row = (await myPeople(mum.id)).trusted.find((p) => p.name === "Ben")!;
    expect(row.confirmed).toBe(false);
    // Only the older person can confirm, and only with the right code.
    expect((await confirmContact(row.id, ben.id, r.code)).ok).toBe(false);
    const wrong = r.code === "000000" ? "111111" : "000000";
    expect((await confirmContact(row.id, mum.id, wrong)).ok).toBe(false);
    expect((await confirmContact(row.id, mum.id, r.code)).ok).toBe(true);
    expect((await contactsOf(mum.id)).map((p) => p.name)).toEqual(["Anna", "Ben"]);
  });

  it("five wrong codes cancel the connection, so it can't be guessed", async () => {
    const inv = await createInvite(mum.id, "contact_invite", "Mum", "Cara");
    if (!inv.ok) throw new Error("invite failed");
    const r = await acceptInvite(inv.token, cara.id);
    if (!r.ok || !r.code) throw new Error("accept failed");
    const row = (await myPeople(mum.id)).trusted.find((p) => p.name === "Cara")!;
    const wrong = r.code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) expect((await confirmContact(row.id, mum.id, wrong)).ok).toBe(false);
    expect((await confirmContact(row.id, mum.id, r.code)).ok).toBe(false);
    expect((await myPeople(mum.id)).trusted.map((p) => p.name)).toEqual(["Anna", "Ben"]);
  });

  it("the older person can have up to three people, even if two links are accepted at once", async () => {
    const i1 = await createInvite(mum.id, "contact_invite", "Mum", "Cara");
    const i2 = await createInvite(mum.id, "contact_invite", "Mum", "Dev");
    if (!i1.ok || !i2.ok) throw new Error("invite failed");
    const [a1, a2] = await Promise.all([acceptInvite(i1.token, cara.id), acceptInvite(i2.token, dev.id)]);
    expect([a1.ok, a2.ok].filter(Boolean)).toHaveLength(1);
    const winner = a1.ok ? a1 : a2;
    const who = a1.ok ? "Cara" : "Dev";
    if (!winner.ok || !winner.code) throw new Error("accept failed");
    const row = (await myPeople(mum.id)).trusted.find((p) => p.name === who)!;
    expect((await confirmContact(row.id, mum.id, winner.code)).ok).toBe(true);
    if (who === "Dev") {
      // Keep the rest of the file's expectations: swap Dev for Cara.
      await removeConnection(row.id, mum.id);
      const i3 = await createInvite(mum.id, "contact_invite", "Mum", "Cara");
      if (!i3.ok) throw new Error("invite failed");
      const a3 = await acceptInvite(i3.token, cara.id);
      if (!a3.ok || !a3.code) throw new Error("accept failed");
      const r3 = (await myPeople(mum.id)).trusted.find((p) => p.name === "Cara")!;
      await confirmContact(r3.id, mum.id, a3.code);
    }
    expect((await myPeople(mum.id)).trusted.map((p) => p.name)).toEqual(["Anna", "Ben", "Cara"]);
    expect((await createInvite(mum.id, "contact_invite", "Mum", "Dev")).ok).toBe(false);
    // A relative's invitation can't push past three either.
    const extra = await createInvite(dev.id, "holder_invite", "Dev", "Mum");
    if (!extra.ok) throw new Error("invite failed");
    expect((await acceptInvite(extra.token, mum.id)).ok).toBe(false);
  });

  it("a turned-off link can't be accepted, and junk tokens are refused", async () => {
    const inv = await createInvite(dev.id, "holder_invite", "Dev", "Mum");
    if (!inv.ok) throw new Error("invite failed");
    expect(await revokeInvite(inv.id, mallory.id)).toBe(false);
    expect(await revokeInvite(inv.id, dev.id)).toBe(true);
    expect((await acceptInvite(inv.token, mum.id)).ok).toBe(false);
    expect((await peekInvite("not-a-token")).state).toBe("missing");
    expect((await acceptInvite("x".repeat(43), mum.id)).ok).toBe(false);
  });

  it("only the older person can turn on the Stop alert", async () => {
    const row = (await myPeople(mum.id)).trusted[0];
    expect(await setAlertOnStop(row.id, anna.id, true)).toBe(false);
    expect(await setAlertOnStop(row.id, mallory.id, true)).toBe(false);
    expect(await setAlertOnStop(row.id, mum.id, true)).toBe(true);
    expect(await setAlertOnStop(row.id, mum.id, false)).toBe(true);
  });
});

describe("asking someone I trust", () => {
  let askId = "";

  it("stores the message encrypted: the database holds no readable text", async () => {
    const r = await createCheckAsk(mum.id, payload, "one_by_one");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    askId = r.id;
    const [raw] = await db.select().from(schema.ask).where(eq(schema.ask.id, askId));
    expect(raw.payload).toBeTruthy();
    expect(raw.payload).not.toContain("parcel");
    expect(raw.payload).not.toContain("2.99");
    expect(raw.payload).not.toContain("royalmail");
  });

  it("only the person asked sees it: not a stranger, not someone still in the queue", async () => {
    const a = await contactAsk(askId, anna.id);
    expect(a?.payload?.text).toBe(SECRET);
    expect(a?.holderName).toBe("Mum");
    expect(await contactAsk(askId, ben.id)).toBeNull(); // queued, not asked yet
    expect(await contactAsk(askId, mallory.id)).toBeNull();
    expect(await contactAsk(askId, mum.id)).toBeNull(); // the holder uses holderAsk
    expect(await holderAsk(askId, anna.id)).toBeNull();
    expect(await holderAsk(askId, mallory.id)).toBeNull();
    const h = await holderAsk(askId, mum.id);
    expect(h?.targets.map((t) => [t.name, t.asked, t.push])).toEqual([
      ["Anna", true, "no_device"],
      ["Ben", false, null],
      ["Cara", false, null],
    ]);
    expect(h?.sent?.heading).toBe(payload.heading);
  });

  it("after 10 minutes with no answer it asks the next person, then shows the official route", async () => {
    const t0 = Date.now();
    await advance(askId, new Date(t0 + 5 * 60_000));
    expect(await contactAsk(askId, ben.id)).toBeNull();
    // The queue job is due 10 minutes after the last person was asked.
    const first = await nextStepIn(askId, new Date(t0));
    expect(first!.seconds).toBeGreaterThan(9 * 60);
    expect(first!.seconds).toBeLessThanOrEqual(10 * 60 + 5);
    await advance(askId, new Date(t0 + 11 * 60_000));
    // The queue delivers at least once: a repeated delivery doesn't skip a person.
    await advance(askId, new Date(t0 + 11 * 60_000));
    expect((await contactAsk(askId, ben.id))?.payload?.text).toBe(SECRET);
    expect(await contactAsk(askId, cara.id)).toBeNull();
    const second = await nextStepIn(askId, new Date(t0 + 11 * 60_000));
    expect(second!.key).not.toBe(first!.key);
    await advance(askId, new Date(t0 + 22 * 60_000));
    expect(await contactAsk(askId, cara.id)).not.toBeNull();
    const h = await holderAsk(askId, mum.id, new Date(t0 + 33 * 60_000));
    expect(h?.gaveUp).toBe(true);
    expect(await nextStepIn(askId, new Date(t0 + 34 * 60_000))).toBeNull();
  });

  it("'Call me, please' tells their people without saying why", async () => {
    const told = await callMe(mum.id);
    expect(told.map((t) => t.name).sort()).toEqual(["Anna", "Ben", "Cara"]);
    expect(await callMe(mallory.id)).toEqual([]);
  });

  it("strangers and wrong answers are refused; a real answer reaches the older person", async () => {
    expect((await answerAsk(askId, mallory.id, "looks_fine")).ok).toBe(false);
    expect((await answerAsk(askId, anna.id, "yes_me")).ok).toBe(false);
    expect((await answerAsk(askId, anna.id, "<script>")).ok).toBe(false);
    expect((await answerAsk(askId, anna.id, "dont")).ok).toBe(true);
    const h = await holderAsk(askId, mum.id);
    expect(h?.targets.find((t) => t.name === "Anna")?.answer).toBe("dont");
  });

  it("a removed contact sees nothing and can't answer", async () => {
    const row = (await myPeople(mum.id)).trusted.find((p) => p.name === "Ben")!;
    expect(await removeConnection(row.id, mallory.id)).toBe(false);
    expect(await removeConnection(row.id, mum.id)).toBe(true);
    expect(await contactAsk(askId, ben.id)).toBeNull();
    expect((await answerAsk(askId, ben.id, "looks_fine")).ok).toBe(false);
    expect((await myPeople(ben.id)).helping).toHaveLength(0);
  });

  it("only the older person can delete it", async () => {
    expect(await deleteAsk(askId, anna.id)).toBe(false);
    expect(await deleteAsk(askId, mum.id)).toBe(true);
    expect(await contactAsk(askId, anna.id)).toBeNull();
  });
});

describe("Is it really you?", () => {
  it("goes to one person, who answers on their own account", async () => {
    const row = (await myPeople(mum.id)).trusted.find((p) => p.name === "Anna")!;
    expect((await createIsItYou(mallory.id, row.id)).ok).toBe(false);
    const r = await createIsItYou(mum.id, row.id);
    if (!r.ok) throw new Error("ask failed");
    expect(await contactAsk(r.id, cara.id)).toBeNull();
    expect((await answerAsk(r.id, anna.id, "dont")).ok).toBe(false);
    expect((await answerAsk(r.id, anna.id, "not_me")).ok).toBe(true);
    expect((await holderAsk(r.id, mum.id))?.targets[0].answer).toBe("not_me");
  });
});

describe("I've lost access", () => {
  it("a trusted person can help start a new, empty account; the old one is untouched and only they confirm it", async () => {
    const annaRow = (await myPeople(anna.id)).helping.find((p) => p.name === "Mum")!;
    // Strangers and the older person can't send one for a row that isn't theirs.
    expect((await createLostAccessInvite(mallory.id, annaRow.id)).ok).toBe(false);
    expect((await createLostAccessInvite(mum.id, annaRow.id)).ok).toBe(false);
    const inv = await createLostAccessInvite(anna.id, annaRow.id);
    if (!inv.ok) throw new Error("invite failed");
    const before = await myPeople(mum.id);
    const r = await acceptInvite(inv.token, mumNew.id);
    expect(r.ok).toBe(true);
    // The new account starts empty except for Anna, who isn't active until she types the code.
    const fresh = await myPeople(mumNew.id);
    expect(fresh.trusted.map((p) => [p.name, p.confirmed])).toEqual([["Anna", false]]);
    expect(await contactsOf(mumNew.id)).toEqual([]);
    const code = (await pendingCodesFor(mumNew.id))[0]?.code;
    expect(code).toMatch(/^\d{6}$/);
    const row = fresh.trusted[0];
    // The older person reads the code; only Anna can type it.
    expect((await confirmContact(row.id, mumNew.id, code)).ok).toBe(false);
    expect((await confirmContact(row.id, mallory.id, code)).ok).toBe(false);
    expect((await confirmContact(row.id, anna.id, code)).ok).toBe(true);
    expect((await contactsOf(mumNew.id)).map((p) => p.name)).toEqual(["Anna"]);
    // The old account is exactly as it was.
    expect(await myPeople(mum.id)).toEqual(before);
  });
});
