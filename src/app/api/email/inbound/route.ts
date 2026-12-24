import { emailForwardingOn, handleReceived, verifyWebhook, type ReceivedEvent } from "@/lib/email/inbound";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Resend's `email.received` webhook. The signature is checked on the raw body before anything else; a replayed
 * delivery does nothing. Logs say only what happened, never the email, its subject or its sender.
 */
export async function POST(req: Request) {
  if (!emailForwardingOn()) return new Response("Not found", { status: 404 });
  const raw = await req.text();
  if (raw.length > 1_000_000) return new Response("Too large", { status: 413 });
  const ok = verifyWebhook(
    raw,
    { id: req.headers.get("svix-id"), timestamp: req.headers.get("svix-timestamp"), signature: req.headers.get("svix-signature") },
    process.env.RESEND_WEBHOOK_SECRET!,
  );
  if (!ok) {
    console.warn(JSON.stringify({ email: "inbound", rejected: "signature" }));
    return new Response("Bad signature", { status: 401 });
  }
  let ev: ReceivedEvent;
  try {
    ev = JSON.parse(raw) as ReceivedEvent;
  } catch {
    return new Response("Bad body", { status: 400 });
  }
  try {
    const outcome = await handleReceived(req.headers.get("svix-id")!, ev);
    console.info(JSON.stringify({ email: "inbound", outcome }));
    // 200 for everything handled, so Resend doesn't retry a duplicate or an address we don't know.
    return Response.json({ ok: true, outcome }, { status: outcome === "fetch_failed" ? 502 : 200 });
  } catch {
    console.error(JSON.stringify({ email: "inbound", failed: true }));
    return new Response("Failed", { status: 500 });
  }
}
