"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { HolderAskView, TargetStatus } from "@/lib/people/asks";
import { ShareBox } from "@/components/ShareBox";
import { deleteAskAction } from "@/app/people/actions";

const WORDS: Record<string, string> = {
  looks_fine: "Looks fine to me",
  dont: "Don't do it",
  will_call: "I'll call you",
  yes_me: "Yes, it's me",
  not_me: "No, it isn't me",
};
const POLL_MS = 4000;
const POLL_FOR_MS = 45 * 60_000;

function line(t: TargetStatus): string {
  if (t.removed) return "no longer one of your people";
  if (t.answer) return `answered “${WORDS[t.answer]}”`;
  if (!t.asked) return "will be asked if nobody answers within 10 minutes";
  if (t.push === "sent") return "alert sent · no answer yet";
  if (t.push === "no_device") return "hasn't turned on alerts · send the link another way below";
  if (t.push === "failed") return "the alert couldn't be sent · send the link another way below";
  return "asked · no answer yet";
}

/** The older person's view: who was asked, whether the alert went, and the answer, updating by itself. */
export function AskStatus({ initial, url }: { initial: HolderAskView; url: string }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [offline, setOffline] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const answered = v.targets.filter((t) => t.answer);
  const waitingOn = v.targets.filter((t) => t.asked && !t.answer && !t.removed);

  useEffect(() => {
    const started = Date.now();
    let stop = false;
    const tick = async () => {
      if (stop || document.hidden || Date.now() - started > POLL_FOR_MS) return;
      try {
        const r = await fetch(`/api/asks/${v.id}`, { cache: "no-store" });
        if (r.ok) {
          setV(await r.json());
          setOffline(false);
        }
      } catch {
        setOffline(true);
      }
    };
    const t = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stop = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [v.id]);

  const notMe = v.kind === "is_it_you" && answered.some((t) => t.answer === "not_me");
  const dont = v.kind === "check" && answered.some((t) => t.answer === "dont");

  return (
    <div className="grid gap-6">
      <h1 className="text-[2rem] font-bold leading-tight">{v.kind === "is_it_you" ? "Is it really you?" : "You asked for help with a check"}</h1>

      {v.sent && (
        <details className="card p-4">
          <summary className="cursor-pointer font-semibold">What you sent: {v.sent.heading}</summary>
          <ul className="mt-2 grid list-disc gap-1 pl-6">
            {v.sent.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </details>
      )}

      {notMe && (
        <div role="alert" className="card border-2 border-danger bg-danger-bg p-5">
          <p className="text-[1.4rem] font-bold text-danger">■ {answered.find((t) => t.answer === "not_me")?.name} says it isn&apos;t them.</p>
          <p className="mt-2">Hang up or stop replying now. Don&apos;t send money, codes or details. Then call them on the number you already have.</p>
        </div>
      )}
      {dont && !notMe && (
        <div role="alert" className="card border-2 border-danger bg-danger-bg p-5">
          <p className="text-[1.4rem] font-bold text-danger">■ {answered.find((t) => t.answer === "dont")?.name} says: Don&apos;t do it.</p>
          <p className="mt-2">Don&apos;t click, pay or reply. If you&apos;re worried it might be real, contact the organisation using a number you already trust.</p>
        </div>
      )}

      <section aria-labelledby="who-h" className="grid gap-2" aria-live="polite">
        <h2 id="who-h" className="text-[1.4rem] font-bold">
          {answered.length ? "Answers" : "Waiting for an answer"}
        </h2>
        <ul className="grid gap-2">
          {v.targets.map((t, i) => (
            <li key={i} className={`card p-4 ${t.answer ? "border-2 border-ok" : ""}`}>
              <span className="font-bold">{t.name}:</span> {line(t)}
            </li>
          ))}
        </ul>
        {!answered.length && !v.gaveUp && <p className="text-ink-soft">This page updates by itself. You can leave it open.</p>}
        {offline && <p role="status">You&apos;re offline. Answers will appear when you&apos;re connected again.</p>}
      </section>

      {v.kind === "is_it_you" && (
        <p className="card p-4">
          A &ldquo;Yes&rdquo; proves the answer came from their HoldLine account on their own phone. It doesn&apos;t prove who is on the phone with you. If in doubt, hang up and
          call them on the number you already have.
        </p>
      )}

      {v.gaveUp && !answered.length && (
        <section aria-labelledby="route-h" className="card grid gap-2 border-2 border-accent p-5">
          <h2 id="route-h" className="text-[1.3rem] font-bold">Nobody has answered yet</h2>
          <p>Don&apos;t wait for them, and don&apos;t click, pay or reply yet.</p>
          <ul className="grid list-disc gap-1 pl-6">
            <li>Contact the organisation another way: the number on the back of your card or on a statement, or their website typed in yourself.</li>
            <li>If it says it&apos;s a family member, call them on the number you already have.</li>
            <li>If you&apos;ve already paid or shared details, go to Help now.</li>
          </ul>
        </section>
      )}

      {waitingOn.length > 0 && !answered.length && (
        <ShareBox
          message={`Could you look at something for me on HoldLine? ${url}`}
          url={url}
          note={`Send this to ${waitingOn.map((t) => t.name).join(" or ")} another way.`}
          terms="Only the people you asked can open it, on the phone where they accepted your invitation."
        />
      )}

      <div className="grid gap-2">
        {!confirm ? (
          <button type="button" className="btn btn-quiet justify-self-start" onClick={() => setConfirm(true)}>
            Delete this request
          </button>
        ) : (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="btn btn-quiet"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  await deleteAskAction(v.id);
                  router.push("/people");
                })
              }
            >
              Yes, delete it
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setConfirm(false)}>
              Keep it
            </button>
          </div>
        )}
        <p className="text-[1rem] text-ink-soft">It&apos;s deleted automatically after 30 days.</p>
      </div>
    </div>
  );
}
