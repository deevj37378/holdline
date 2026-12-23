import { handleSchedule } from "@vercel/schedules";
import { purgeExpired } from "@/lib/jobs/purge";
import { hit } from "@/lib/ai/guard";
import { sendCheckIns } from "@/lib/protect/repo";

/**
 * Daily retention job, run by Vercel Schedules (private function target).
 * handleSchedule only checks that schedule headers are present; it doesn't
 * authenticate. So the job is harmless if reached another way: it only applies
 * the published retention rules, and runs at most 4 times an hour.
 */
export const POST = handleSchedule(async (meta) => {
  if (!(await hit("purge_job", "global", 4))) return;
  const r = await purgeExpired();
  // Counts only: never case content.
  console.log(JSON.stringify({ job: "purge", run: meta.executionId, ...r }));
  // The 3-month "Protect me" check-in rides on the same daily run.
  const c = await sendCheckIns();
  console.log(JSON.stringify({ job: "check_in", run: meta.executionId, ...c }));
});
