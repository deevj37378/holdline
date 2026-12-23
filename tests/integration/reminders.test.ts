import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { createReminder, sendReminder } from "@/lib/jobs/reminders";

const u = { id: `test-remind-${randomUUID()}`, name: "Remind" };

beforeAll(async () => {
  await db.insert(schema.user).values({ id: u.id, name: u.name, email: `${u.id}@example.com` });
});
afterAll(async () => {
  await db.delete(schema.user).where(eq(schema.user.id, u.id));
});

describe("reminders", () => {
  it("without the queue (outside Vercel) a reminder isn't kept, so the person is told to use their calendar", async () => {
    const r = await createReminder(u.id, new Date(Date.now() + 3600_000));
    expect(r.ok).toBe(false);
    expect(await db.select().from(schema.reminder).where(eq(schema.reminder.userId, u.id))).toHaveLength(0);
  });

  it("is sent once, even when the queue delivers it twice, and holds only a time", async () => {
    const id = randomUUID();
    const due = new Date(Date.now() - 1000);
    await db.insert(schema.reminder).values({ id, userId: u.id, dueAt: due });
    const [row] = await db.select().from(schema.reminder).where(eq(schema.reminder.id, id));
    expect(Object.keys(row).sort()).toEqual(["createdAt", "dueAt", "id", "sentAt", "userId"]);
    expect(await sendReminder(id)).toBe("no_device");
    expect(await sendReminder(id)).toBe("skipped");
  });

  it("an early delivery is retried rather than sent", async () => {
    const id = randomUUID();
    await db.insert(schema.reminder).values({ id, userId: u.id, dueAt: new Date(Date.now() + 3600_000) });
    await expect(sendReminder(id)).rejects.toThrow("early");
  });
});
