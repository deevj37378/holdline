import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { callMe, stopAlertsFor } from "@/lib/people/asks";
import { removeConnection } from "@/lib/people/repo";
import { saveProtect, sharedProtectFor } from "@/lib/protect/repo";
import { exportData } from "@/lib/account";
import { sendReminder } from "@/lib/jobs/reminders";

/** Every new surface from stages 2–6, for a removed person and a stranger. (Signed-out visitors: tests/e2e/permissions.spec.ts.) */
const mum = { id: `test-perm-m-${randomUUID()}`, name: "Mum" };
const anna = { id: `test-perm-a-${randomUUID()}`, name: "Anna" };
const stranger = { id: `test-perm-s-${randomUUID()}`, name: "Stranger" };
const row = randomUUID();

beforeAll(async () => {
  await db.insert(schema.user).values([mum, anna, stranger].map((u) => ({ ...u, email: `${u.id}@example.com` })));
  const t = new Date(Date.now() - 60_000);
  await db.insert(schema.trustedContact).values({ id: row, holderId: mum.id, contactId: anna.id, holderName: "Mum", contactName: "Anna", acceptedAt: t, confirmedAt: t, alertOnStop: true });
  await db.insert(schema.checkHistory).values({ id: randomUUID(), userId: mum.id, kind: "message", result: "stop" });
  await saveProtect(mum.id, { v: 1, answers: { phone: "android", email: "gmail", screen: "no" }, jobs: { email_2sv: "done" } }, { shared: true });
});
afterAll(async () => {
  await db.delete(schema.user).where(inArray(schema.user.id, [mum.id, anna.id, stranger.id]));
});

describe("a removed person and a stranger see nothing", () => {
  it("while connected, Anna sees only what Mum chose to share", async () => {
    expect(await sharedProtectFor(anna.id)).toHaveLength(1);
    expect(await stopAlertsFor(anna.id)).toHaveLength(1);
    expect((await callMe(mum.id)).map((x) => x.name)).toEqual(["Anna"]);
  });

  it("a stranger sees none of it", async () => {
    expect(await sharedProtectFor(stranger.id)).toEqual([]);
    expect(await stopAlertsFor(stranger.id)).toEqual([]);
    const d = await exportData(stranger.id);
    expect(JSON.stringify(d)).not.toContain("Mum");
  });

  it("once Mum removes her, Anna sees nothing and isn't told anything", async () => {
    expect(await removeConnection(row, mum.id)).toBeTruthy();
    expect(await sharedProtectFor(anna.id)).toEqual([]);
    expect(await stopAlertsFor(anna.id)).toEqual([]);
    expect(await callMe(mum.id)).toEqual([]);
    const d = await exportData(anna.id);
    expect(d.peopleIHelp.every((p) => p.removed)).toBe(true);
  });

  it("a reminder only ever goes to the person who set it", async () => {
    const id = randomUUID();
    await db.insert(schema.reminder).values({ id, userId: mum.id, dueAt: new Date(Date.now() - 1000) });
    // Sending looks up the owner itself: nobody can choose who receives it.
    expect(await sendReminder(id)).toBe("no_device");
    const [r] = await db.select().from(schema.reminder).where(eq(schema.reminder.id, id));
    expect(r.userId).toBe(mum.id);
  });
});
