import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { accountOverview, deleteAccount, deviceName, exportData, signOutEverywhere } from "@/lib/account";

const mum = { id: `test-acc-m-${randomUUID()}`, name: "Mum" };
const anna = { id: `test-acc-a-${randomUUID()}`, name: "Anna" };
const ben = { id: `test-acc-b-${randomUUID()}`, name: "Ben" };
const myCase = randomUUID();
const annasCase = randomUUID();

beforeAll(async () => {
  await db.insert(schema.user).values([mum, anna, ben].map((u) => ({ ...u, email: `${u.id}@example.com` })));
  const t = new Date();
  await db.insert(schema.trustedContact).values({ id: randomUUID(), holderId: mum.id, contactId: anna.id, holderName: "Mum", contactName: "Anna", acceptedAt: t, confirmedAt: t });
  await db.insert(schema.checkHistory).values({ id: randomUUID(), userId: mum.id, kind: "payment", result: "stop" });
  await db.insert(schema.session).values({ id: randomUUID(), userId: mum.id, token: randomUUID(), expiresAt: new Date(Date.now() + 86_400_000), userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1", createdAt: t, updatedAt: t });
  await db.insert(schema.caseTable).values([
    { id: myCase, title: "Made-up case Mum started", personName: "Mum", createdBy: mum.id },
    { id: annasCase, title: "Made-up case Anna started", personName: "Gran", createdBy: anna.id },
  ]);
  await db.insert(schema.caseMember).values([
    { caseId: myCase, userId: mum.id, role: "owner", displayName: "Mum" },
    { caseId: annasCase, userId: anna.id, role: "owner", displayName: "Anna" },
    { caseId: annasCase, userId: mum.id, role: "helper", displayName: "Mum" },
  ]);
  await db.insert(schema.note).values({ id: randomUUID(), caseId: annasCase, authorId: mum.id, authorName: "Mum", text: "Made-up note by Mum" });
  // Things Mum added to Anna's case, and a link she made there.
  await db.insert(schema.caseEvent).values({ id: randomUUID(), caseId: annasCase, text: "Made-up event Mum added", createdBy: mum.id });
  await db.insert(schema.shareLink).values({ id: randomUUID(), caseId: annasCase, purpose: "people_check", tokenHash: randomUUID(), createdBy: mum.id, askerName: "Mum", recipientName: "Ben", expiresAt: new Date(Date.now() + 86_400_000) });
  await db.update(schema.caseTable).set({ mainTalkerUserId: mum.id }).where(eq(schema.caseTable.id, annasCase));
  // Anna's invitation, which Mum accepted.
  await db.insert(schema.peopleInvite).values({ id: randomUUID(), kind: "holder_invite", tokenHash: randomUUID(), createdBy: anna.id, fromName: "Anna", toName: "Mum", expiresAt: new Date(Date.now() + 86_400_000), usedAt: t, usedBy: mum.id });
});
afterAll(async () => {
  await db.delete(schema.caseTable).where(inArray(schema.caseTable.id, [myCase, annasCase]));
  await db.delete(schema.user).where(inArray(schema.user.id, [mum.id, anna.id, ben.id]));
});

describe("Your account", () => {
  it("names devices plainly", () => {
    expect(deviceName("Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36")).toBe("Android phone · Chrome");
    expect(deviceName(null)).toBe("A device");
  });

  it("shows history, who sees what and devices; the download has their own data and none of a stranger's", async () => {
    const o = await accountOverview(mum.id, "x");
    expect(o.history.map((h) => h.result)).toEqual(["stop"]);
    expect(o.trusted.map((p) => p.name)).toEqual(["Anna"]);
    expect(o.sessions[0].name).toBe("iPhone · Safari");
    const d = await exportData(mum.id);
    expect(d.checkHistory).toHaveLength(1);
    expect(d.cases.map((c) => c.case.title).sort()).toEqual(["Made-up case Anna started", "Made-up case Mum started"]);
    expect((await exportData(ben.id)).cases).toEqual([]);
    expect(JSON.stringify(await exportData(ben.id))).not.toContain("Made-up");
  });

  it("delete removes everything of theirs, keeps others' cases, and ends connections", async () => {
    const r = await deleteAccount(mum.id);
    expect(r).toEqual({ cases: 1, connections: 1 });
    expect(await db.select().from(schema.user).where(eq(schema.user.id, mum.id))).toHaveLength(0);
    expect(await db.select().from(schema.caseTable).where(eq(schema.caseTable.id, myCase))).toHaveLength(0);
    expect(await db.select().from(schema.caseTable).where(eq(schema.caseTable.id, annasCase))).toHaveLength(1);
    expect(await db.select().from(schema.note).where(eq(schema.note.caseId, annasCase))).toHaveLength(0);
    expect(await db.select().from(schema.checkHistory).where(eq(schema.checkHistory.userId, mum.id))).toHaveLength(0);
    expect(await db.select().from(schema.trustedContact).where(eq(schema.trustedContact.holderId, mum.id))).toHaveLength(0);
    expect(await db.select().from(schema.session).where(eq(schema.session.userId, mum.id))).toHaveLength(0);
    expect(await signOutEverywhere(mum.id)).toBe(0);
    // Nothing anywhere still holds her ID: every text column of every table.
    const cols = await db.execute<{ table_name: string; column_name: string }>(sql`select table_name, column_name from information_schema.columns where table_schema = 'public' and data_type = 'text'`);
    const left: string[] = [];
    for (const c of cols) {
      const [{ n }] = await db.execute<{ n: number }>(sql`select count(*)::int as n from ${sql.identifier(c.table_name)} where ${sql.identifier(c.column_name)} = ${mum.id}`);
      if (n) left.push(`${c.table_name}.${c.column_name}`);
    }
    expect(left).toEqual([]);
    // Her link in Anna's case stops working; what she added stays in Anna's case without her ID.
    const links = await db.select({ revokedAt: schema.shareLink.revokedAt }).from(schema.shareLink).where(eq(schema.shareLink.caseId, annasCase));
    expect(links.every((l) => l.revokedAt)).toBe(true);
    expect(await db.select().from(schema.caseEvent).where(eq(schema.caseEvent.caseId, annasCase))).toHaveLength(1);
  });
});
