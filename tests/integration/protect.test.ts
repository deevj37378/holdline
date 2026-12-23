import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { getProtect, saveProtect, sendCheckIns, sharedProtectFor } from "@/lib/protect/repo";

const holder = { id: `test-ph-${randomUUID()}`, name: "Holder" };
const helper = { id: `test-pc-${randomUUID()}`, name: "Helper" };
const stranger = { id: `test-ps-${randomUUID()}`, name: "Stranger" };
const ids = [holder.id, helper.id, stranger.id];

beforeAll(async () => {
  await db.insert(schema.user).values([holder, helper, stranger].map((u) => ({ ...u, email: `${u.id}@example.com` })));
  await db.insert(schema.trustedContact).values({ id: randomUUID(), holderId: holder.id, contactId: helper.id, holderName: "Mum", contactName: "Helper", acceptedAt: new Date(), confirmedAt: new Date() });
});
afterAll(async () => {
  await db.delete(schema.user).where(inArray(schema.user.id, ids));
});

const progress = { v: 1 as const, answers: { phone: "iphone" as const, email: "gmail" as const, screen: "no" as const }, jobs: { email_2sv: "done" as const, bank_2sv: "done" as const } };

describe("Protect me on the account", () => {
  it("is private until the older person shares it, and then shows only the count", async () => {
    await saveProtect(holder.id, progress);
    expect((await getProtect(holder.id))?.progress?.jobs).toEqual(progress.jobs);
    expect(await sharedProtectFor(helper.id)).toEqual([]);
    await saveProtect(holder.id, progress, { shared: true });
    const seen = await sharedProtectFor(helper.id);
    expect(seen).toHaveLength(1);
    expect(Object.keys(seen[0]).sort()).toEqual(["done", "holderName", "id", "of"]);
    expect(seen[0].done).toBe(2);
    expect(await sharedProtectFor(stranger.id)).toEqual([]);
    await saveProtect(holder.id, progress, { shared: false });
    expect(await sharedProtectFor(helper.id)).toEqual([]);
  });

  it("the 3-month check-in is sent once when due, then not again for 3 months", async () => {
    await saveProtect(holder.id, progress, { checkIn: true });
    expect((await sendCheckIns()).due).toBe(0);
    const later = new Date(Date.now() + 92 * 86_400_000);
    const first = await sendCheckIns(later);
    expect(first.due).toBeGreaterThanOrEqual(1);
    const [row] = await db.select().from(schema.protectProgress).where(eq(schema.protectProgress.userId, holder.id));
    expect(row.lastCheckInAt?.getTime()).toBe(later.getTime());
    const again = await sendCheckIns(new Date(later.getTime() + 1000));
    const mine = await db.select().from(schema.protectProgress).where(eq(schema.protectProgress.userId, holder.id));
    expect(mine[0].lastCheckInAt?.getTime()).toBe(later.getTime());
    expect(again.due).toBe(0);
  });
});
