import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createHmac, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

// Made-up keys for this test only.
const SECRET = `whsec_${Buffer.from("test-secret-for-holdline-only").toString("base64")}`;
process.env.RESEND_API_KEY = "re_test_not_real";
process.env.RESEND_WEBHOOK_SECRET = SECRET;
process.env.RESEND_INBOUND_DOMAIN = "test-inbound.resend.app";

const { POST } = await import("@/app/api/email/inbound/route");
const { myAddress, replaceAddress, verifyWebhook, looksLikePaymentAlert, PER_PERSON_PER_DAY } = await import("@/lib/email/inbound");

const person = { id: `test-em-${randomUUID()}`, name: "Test" };
const SCAM = "Test Bank: we've noticed a problem. Reply with the 6 digit code we just sent you to keep your account open.";
let fetched: string[] = [];

function sign(body: string, id = `msg_${randomUUID()}`, ts = Math.floor(Date.now() / 1000)) {
  const key = Buffer.from(SECRET.slice(6), "base64");
  const sig = createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64");
  return { "svix-id": id, "svix-timestamp": String(ts), "svix-signature": `v1,${sig}` };
}
function event(to: string, emailId = `em_${randomUUID()}`) {
  return JSON.stringify({ type: "email.received", created_at: new Date().toISOString(), data: { email_id: emailId, from: "someone@example.com", to: [to], subject: "Made up" } });
}
const post = (body: string, headers: Record<string, string>) => POST(new Request("http://localhost/api/email/inbound", { method: "POST", body, headers }));

beforeAll(async () => {
  await db.insert(schema.user).values({ ...person, email: `${person.id}@example.com`, isAnonymous: true });
  // Resend's API, faked: the received email is a made-up scam. Nothing else is reachable in tests.
  vi.stubGlobal("fetch", async (url: string | URL) => {
    const u = String(url);
    if (u.startsWith("https://api.resend.com/emails/receiving/")) {
      fetched.push(u);
      return Response.json({ object: "email", id: u.split("/").pop(), from: "Test Forwarder <test@example.com>", to: ["x"], subject: "Fwd: account", text: SCAM, html: null, headers: {} });
    }
    throw new Error("no network in tests");
  });
});
afterEach(() => (fetched = []));
afterAll(async () => {
  vi.unstubAllGlobals();
  await db.delete(schema.user).where(eq(schema.user.id, person.id));
});

describe("forward an email (stage 5.4)", () => {
  it("verifies Svix signatures: right key and time only", () => {
    const body = "{}";
    const h = sign(body);
    const asArgs = { id: h["svix-id"], timestamp: h["svix-timestamp"], signature: h["svix-signature"] };
    expect(verifyWebhook(body, asArgs, SECRET)).toBe(true);
    expect(verifyWebhook(body + " ", asArgs, SECRET)).toBe(false);
    expect(verifyWebhook(body, asArgs, `whsec_${Buffer.from("another").toString("base64")}`)).toBe(false);
    expect(verifyWebhook(body, { ...asArgs, timestamp: String(Number(asArgs.timestamp) - 600) }, SECRET)).toBe(false);
    expect(verifyWebhook(body, { ...asArgs, signature: null }, SECRET)).toBe(false);
  });

  it("a signed made-up email is fetched, checked, and only the result is kept", async () => {
    const address = await myAddress(person.id);
    expect(address).toMatch(/^[a-z0-9]{14}@test-inbound\.resend\.app$/);
    const body = event(address);
    const res = await post(body, sign(body));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ outcome: "checked" });
    expect(fetched).toHaveLength(1);
    const rows = await db.select().from(schema.emailCheck).where(eq(schema.emailCheck.userId, person.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].result).toBe("stop");
    // Nothing from the email itself is stored: not its words, subject or sender.
    const stored = JSON.stringify(rows[0]);
    for (const piece of ["6 digit code", "Fwd: account", "test@example.com", "keep your account open"]) expect(stored).not.toContain(piece);
    const hist = await db.select().from(schema.checkHistory).where(eq(schema.checkHistory.userId, person.id));
    expect(hist.map((h) => [h.kind, h.result])).toEqual([["email", "stop"]]);
  });

  it("rejects a bad signature and ignores a replayed delivery", async () => {
    const address = await myAddress(person.id);
    const body = event(address);
    expect((await post(body, { ...sign(body), "svix-signature": "v1,AAAA" })).status).toBe(401);
    const h = sign(body);
    expect(await (await post(body, h)).json()).toMatchObject({ outcome: "checked" });
    expect(await (await post(body, h)).json()).toMatchObject({ outcome: "duplicate" });
    expect(fetched).toHaveLength(1);
  });

  it("an address nobody owns, or a replaced one, does nothing", async () => {
    const old = await myAddress(person.id);
    await replaceAddress(person.id);
    const body = event(old);
    expect(await (await post(body, sign(body))).json()).toMatchObject({ outcome: "not_for_us" });
    const other = event("someone@another-domain.example");
    expect(await (await post(other, sign(other))).json()).toMatchObject({ outcome: "not_for_us" });
    expect(fetched).toHaveLength(0);
  });

  it(`stops after ${PER_PERSON_PER_DAY} a day for one person`, async () => {
    const address = await myAddress(person.id);
    const have = (await db.select().from(schema.emailCheck).where(eq(schema.emailCheck.userId, person.id))).length;
    for (let i = have; i < PER_PERSON_PER_DAY; i++) {
      const b = event(address);
      await post(b, sign(b));
    }
    const b = event(address);
    expect(await (await post(b, sign(b))).json()).toMatchObject({ outcome: "limit" });
  });

  it("spots a bank payment alert, for the extra question", () => {
    expect(looksLikePaymentAlert("Test Bank: a payment of £450.00 to J SMITH was made from your card ending 1234.")).toBe(true);
    expect(looksLikePaymentAlert("Hi, are we still on for lunch on Friday?")).toBe(false);
  });

  it("is hidden when Resend isn't set up", async () => {
    const k = process.env.RESEND_API_KEY;
    delete process.env.RESEND_API_KEY;
    const body = event("x@test-inbound.resend.app");
    expect((await post(body, sign(body))).status).toBe(404);
    process.env.RESEND_API_KEY = k;
  });
});
