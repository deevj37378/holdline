import { handleCallback } from "@vercel/queue";
import { advance, nextStepIn } from "@/lib/people/asks";
import { sendReminder } from "@/lib/jobs/reminders";
import { enqueue, Job } from "@/lib/jobs/queue";

/**
 * Delayed jobs from Vercel Queues: moving an unanswered ask on, and reminders.
 * A private function: the proxy answers 404 to anyone else. Only IDs arrive here.
 */
export const POST = handleCallback(
  async (message: unknown, meta) => {
    const job = Job.safeParse(message);
    if (!job.success) return;
    if (job.data.type === "remind") {
      const status = await sendReminder(job.data.id);
      console.info(JSON.stringify({ job: "remind", status, delivery: meta.deliveryCount }));
      return;
    }
    await advance(job.data.id);
    // Still waiting for someone: queue the next step (the next person, or showing the official route).
    const next = await nextStepIn(job.data.id);
    if (next) await enqueue({ type: "advance", id: job.data.id }, next.seconds, `advance-${job.data.id}-${next.key}`);
    console.info(JSON.stringify({ job: "advance", next: Boolean(next), delivery: meta.deliveryCount }));
  },
  { retry: (_e, meta) => (meta.deliveryCount > 5 ? { acknowledge: true } : { afterSeconds: 60 }) },
);
