import "server-only";
import { and, eq, lt, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { purgeAsks } from "@/lib/people/asks";

export const RETENTION_DAYS = 90;
/** Rows flagged is_sample by an old, removed feature go sooner. */
export const SAMPLE_RETENTION_DAYS = 7;

/**
 * Daily retention job. Deletes cases with no activity for 90 days (cascades
 * remove everything in them), plus expired sessions and rate-limit windows.
 * Safe to run more than once, and safe if triggered early: it only ever
 * applies the published retention rule.
 */
export async function purgeExpired(now = new Date()) {
  const cutoff = new Date(now.getTime() - RETENTION_DAYS * 86_400_000);
  const sampleCutoff = new Date(now.getTime() - SAMPLE_RETENTION_DAYS * 86_400_000);
  const cases = await db
    .delete(schema.caseTable)
    .where(or(lt(schema.caseTable.lastActivityAt, cutoff), and(eq(schema.caseTable.isSample, true), lt(schema.caseTable.lastActivityAt, sampleCutoff))))
    .returning({ id: schema.caseTable.id });
  const sessions = await db.delete(schema.session).where(lt(schema.session.expiresAt, now)).returning({ id: schema.session.id });
  // Reminders: a day after they're sent, or 8 days after they were due if never sent.
  const reminders = await db
    .delete(schema.reminder)
    .where(or(lt(schema.reminder.sentAt, new Date(now.getTime() - 86_400_000)), lt(schema.reminder.dueAt, new Date(now.getTime() - 8 * 86_400_000))))
    .returning({ id: schema.reminder.id });
  const counters = await db.delete(schema.rateCounter).where(lt(schema.rateCounter.expiresAt, now)).returning({ k: schema.rateCounter.key });
  // Guest accounts with no case left and no activity for the retention period.
  const guests = await db
    .delete(schema.user)
    .where(
      and(
        sql`${schema.user.isAnonymous} = true`,
        lt(schema.user.createdAt, cutoff),
        // Idle means no session used within the retention period, not just "signed up long ago".
        sql`not exists (select 1 from session s where s.user_id = ${schema.user.id} and s.updated_at >= ${cutoff.toISOString()}::timestamptz)`,
        sql`not exists (select 1 from case_member m where m.user_id = ${schema.user.id})`,
        // Never someone who is in a circle: they'd lose their people without being told.
        sql`not exists (select 1 from trusted_contact c where (c.holder_id = ${schema.user.id} or c.contact_id = ${schema.user.id}) and c.removed_at is null)`,
        sql`not exists (select 1 from passkey p where p.user_id = ${schema.user.id})`,
      ),
    )
    .returning({ id: schema.user.id });
  // Invitation links that were used, turned off or expired, and connections that ended, hold names: they go after 90 days.
  await db.delete(schema.peopleInvite).where(lt(schema.peopleInvite.expiresAt, cutoff));
  await db.delete(schema.trustedContact).where(lt(schema.trustedContact.removedAt, cutoff));
  // Saved asks (encrypted message text) go after 30 days.
  const asks = await purgeAsks(now);
  // Push subscriptions that haven't worked for 90 days.
  await db.delete(schema.pushSubscription).where(and(lt(schema.pushSubscription.createdAt, cutoff), or(sql`${schema.pushSubscription.lastOkAt} is null`, lt(schema.pushSubscription.lastOkAt, cutoff))));
  return { asks, cases: cases.length, sessions: sessions.length, rateCounters: counters.length, guests: guests.length, reminders: reminders.length };
}
