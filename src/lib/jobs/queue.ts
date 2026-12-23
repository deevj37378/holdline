import "server-only";
import { z } from "zod";
import { send } from "@vercel/queue";

/**
 * Delayed jobs on Vercel Queues. A message holds only a job type and an ID, never content.
 * Delivery is at least once, so every job must be safe to run twice.
 */
export const JOBS_TOPIC = "holdline-jobs";
export const Job = z.object({ type: z.enum(["advance", "remind"]), id: z.string().uuid() });
export type Job = z.infer<typeof Job>;

const MAX_DELAY = 7 * 86_400;

/** Queues a job to run after `delaySeconds`. False if it couldn't be queued (callers keep a backup). Off outside Vercel. */
export async function enqueue(job: Job, delaySeconds: number, key: string): Promise<boolean> {
  if (!process.env.VERCEL && !process.env.VERCEL_ENV) {
    console.info(JSON.stringify({ queue: job.type, sent: false, reason: "not_on_vercel" }));
    return false;
  }
  const delay = Math.max(0, Math.min(MAX_DELAY, Math.ceil(delaySeconds)));
  try {
    await send(JOBS_TOPIC, job, { delaySeconds: delay, retentionSeconds: Math.min(MAX_DELAY, Math.max(3600, delay + 3600)), idempotencyKey: key });
    console.info(JSON.stringify({ queue: job.type, sent: true, delay }));
    return true;
  } catch (e) {
    // The error's name and message only: they never hold message content (the queue holds only IDs).
    console.error(JSON.stringify({ queue: job.type, sent: false, error: e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 200) : "unknown" }));
    return false;
  }
}
