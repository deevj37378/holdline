import { handleSchedule } from "@vercel/schedules";
import { purgeExpired } from "@/lib/jobs/purge";

/**
 * Daily retention job, run by Vercel Schedules (private function target).
 * handleSchedule rejects requests that aren't schedule invocations. Even if
 * reached some other way, it only applies the published 90-day rule.
 */
export const POST = handleSchedule(async (meta) => {
  const r = await purgeExpired();
  // Counts only: never case content.
  console.log(JSON.stringify({ job: "purge", run: meta.executionId, ...r }));
});
