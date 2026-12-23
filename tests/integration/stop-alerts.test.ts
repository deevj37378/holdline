import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { stopAlertsFor } from "@/lib/people/asks";

const holder = { id: `test-sh-${randomUUID()}`, name: "Holder" };
const helper = { id: `test-sc-${randomUUID()}`, name: "Helper" };
const other = { id: `test-so-${randomUUID()}`, name: "Other" };
const row = randomUUID();

beforeAll(async () => {
  await db.insert(schema.user).values([holder, helper, other].map((u) => ({ ...u, email: `${u.id}@example.com` })));
  const t = new Date(Date.now() - 60_000);
  await db.insert(schema.trustedContact).values([
    { id: row, holderId: holder.id, contactId: helper.id, holderName: "Mum", contactName: "Helper", acceptedAt: t, confirmedAt: t, alertOnStop: false },
    { id: randomUUID(), holderId: holder.id, contactId: other.id, holderName: "Mum", contactName: "Other", acceptedAt: t, confirmedAt: t, alertOnStop: false },
  ]);
  await db.insert(schema.checkHistory).values([
    { id: randomUUID(), userId: holder.id, kind: "payment", result: "stop" },
    { id: randomUUID(), userId: holder.id, kind: "message", result: "check_first" },
  ]);
});
afterAll(async () => {
  await db.delete(schema.user).where(inArray(schema.user.id, [holder.id, helper.id, other.id]));
});

describe("Stop results inside the app", () => {
  it("only reach a helper the older person chose, and only the kind and day", async () => {
    expect(await stopAlertsFor(helper.id)).toEqual([]);
    await db.update(schema.trustedContact).set({ alertOnStop: true }).where(eq(schema.trustedContact.id, row));
    const seen = await stopAlertsFor(helper.id);
    expect(seen.map((x) => [x.holderName, x.kind])).toEqual([["Mum", "payment"]]);
    expect(Object.keys(seen[0]).sort()).toEqual(["at", "holderName", "kind"]);
    expect(await stopAlertsFor(other.id)).toEqual([]);
    expect(await stopAlertsFor(helper.id, new Date(Date.now() + 8 * 86_400_000))).toEqual([]);
  });
});
