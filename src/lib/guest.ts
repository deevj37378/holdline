import "server-only";
import { db } from "@/db";
import { sql } from "drizzle-orm";

/**
 * Called when a guest upgrades to a real account. Everything the guest owned
 * moves to the new user so no case is lost. Better Auth then deletes the
 * anonymous user (cascading only its own session rows).
 *
 * Each case-owning table is listed in GUEST_OWNED_COLUMNS so the transfer stays
 * complete as the schema grows (a unit test checks the list against the schema).
 */
export const GUEST_OWNED_COLUMNS: { table: string; column: string }[] = [
  { table: "case_member", column: "user_id" },
  { table: "case", column: "created_by" },
  { table: "story_account", column: "created_by" },
  { table: "case_event", column: "created_by" },
  { table: "activity", column: "actor_id" },
  { table: "rehearsal", column: "created_by" },
  { table: "share_link", column: "created_by" },
  { table: "task", column: "created_by" },
  { table: "task", column: "assignee_user_id" },
  { table: "note", column: "author_id" },
  { table: "case", column: "main_talker_user_id" },
];

export async function transferGuestData(fromUserId: string, toUserId: string) {
  if (fromUserId === toUserId) return;
  await db.transaction(async (tx) => {
    // If the account is already a member of a case the guest was in, keep one membership (owner wins).
    await tx.execute(sql`update case_member m set role = 'owner' from case_member g
      where m.user_id = ${toUserId} and g.user_id = ${fromUserId} and g.case_id = m.case_id and g.role = 'owner'`);
    await tx.execute(sql`delete from case_member g using case_member m
      where g.user_id = ${fromUserId} and m.user_id = ${toUserId} and g.case_id = m.case_id`);
    for (const t of GUEST_OWNED_COLUMNS) {
      await tx.execute(
        sql`update ${sql.identifier(t.table)} set ${sql.identifier(t.column)} = ${toUserId} where ${sql.identifier(t.column)} = ${fromUserId}`,
      );
    }
  });
}
