import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { SEALED_COLUMNS } from "@/db/sealed-columns";

const u = { id: `test-seal-${randomUUID()}`, name: "Seal" };
const caseId = randomUUID();
const SECRET = "Made-up secret: Aunt Rosa paid 4,250 to the courier at 12 Elm Row";

beforeAll(async () => {
  await db.insert(schema.user).values({ ...u, email: `${u.id}@example.com` });
  await db.insert(schema.caseTable).values({ id: caseId, title: `${SECRET} title`, personName: `${SECRET} name`, createdBy: u.id });
  await db.insert(schema.caseMember).values({ caseId, userId: u.id, role: "owner", displayName: `${SECRET} member` });
  const acc = randomUUID();
  await db.insert(schema.storyAccount).values({ id: acc, caseId, kind: "message", givenBy: `${SECRET} by`, givenTo: `${SECRET} to`, occurredOn: `${SECRET} on`, text: `${SECRET} text`, createdBy: u.id });
  await db.insert(schema.payment).values({ id: randomUUID(), caseId, accountId: acc, status: "made", amount: "4250", currency: "GBP", payee: `${SECRET} payee`, reason: `${SECRET} reason`, quote: `${SECRET} pquote` });
  const claimId = randomUUID();
  await db.insert(schema.claim).values({ id: claimId, caseId, accountId: acc, quote: `${SECRET} quote`, summary: `${SECRET} summary`, saidBy: `${SECRET} said`, namedPerson: `${SECRET} named` });
  await db.insert(schema.caseEvent).values({ id: randomUUID(), caseId, text: `${SECRET} event`, createdBy: u.id });
  await db.insert(schema.note).values({ id: randomUUID(), caseId, authorId: u.id, authorName: `${SECRET} author`, text: `${SECRET} note` });
  await db.insert(schema.task).values({ id: randomUUID(), caseId, title: `${SECRET} task`, createdBy: u.id });
});
afterAll(async () => {
  await db.delete(schema.caseTable).where(eq(schema.caseTable.id, caseId));
  await db.delete(schema.user).where(eq(schema.user.id, u.id));
});

describe("case content at rest", () => {
  it("the raw tables hold none of the text that was saved", async () => {
    let looked = 0;
    for (const [table, cols] of Object.entries(SEALED_COLUMNS)) {
      const where = table === "case" ? sql`id = ${caseId}` : sql`case_id = ${caseId}`;
      const rows = (await db.execute(sql`select ${sql.raw(cols.map((c) => `"${c}"`).join(", "))} from ${sql.identifier(table)} where ${where}`)) as unknown as Record<string, string | null>[];
      for (const r of rows)
        for (const c of cols) {
          const v = r[c];
          if (v == null) continue;
          looked++;
          expect(v, `${table}.${c}`).not.toContain("Made-up");
          expect(v, `${table}.${c}`).not.toContain("Rosa");
          expect(v, `${table}.${c}`).not.toContain("4250");
          expect(v.startsWith("v1."), `${table}.${c}`).toBe(true);
        }
    }
    expect(looked).toBe(20);
  });

  it("reads back as the original text through the app", async () => {
    const [c] = await db.select().from(schema.caseTable).where(eq(schema.caseTable.id, caseId));
    expect(c.title).toBe(`${SECRET} title`);
    const [p] = await db.select().from(schema.payment).where(eq(schema.payment.caseId, caseId));
    expect(p.amount).toBe("4250");
  });

  it("a value moved to another column doesn't decrypt there", async () => {
    await db.execute(sql`update "case" set person_name = title where id = ${caseId}`);
    const [c] = await db.select().from(schema.caseTable).where(eq(schema.caseTable.id, caseId));
    expect(c.personName).not.toContain("Made-up");
  });
});
