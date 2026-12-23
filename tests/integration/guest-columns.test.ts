import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { GUEST_OWNED_COLUMNS } from "@/lib/guest";

/** Tables that belong to the login itself, not to what the guest made: Better Auth handles them. */
const AUTH_ONLY = new Set(["session.user_id", "account.user_id", "passkey.user_id"]);

describe("guest upgrade", () => {
  it("moves every column that points at a user", async () => {
    const rows = await db.execute<{ t: string; c: string }>(sql`
      select tc.table_name as t, kcu.column_name as c
      from information_schema.table_constraints tc
      join information_schema.key_column_usage kcu on kcu.constraint_name = tc.constraint_name and kcu.table_schema = tc.table_schema
      join information_schema.constraint_column_usage ccu on ccu.constraint_name = tc.constraint_name and ccu.table_schema = tc.table_schema
      where tc.constraint_type = 'FOREIGN KEY' and ccu.table_name = 'user' and tc.table_schema = 'public'`);
    const listed = new Set(GUEST_OWNED_COLUMNS.map((x) => `${x.table}.${x.column}`));
    const missing = [...rows].map((r) => `${r.t}.${r.c}`).filter((k) => !listed.has(k) && !AUTH_ONLY.has(k));
    expect(missing).toEqual([]);
  });
});
