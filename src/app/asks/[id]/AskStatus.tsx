"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { CaseRequest, HolderAskView, TargetStatus } from "@/lib/people/asks";
import { ShareBox } from "@/components/ShareBox";
import { answerCaseRequestAction, deleteAskAction } from "@/app/people/actions";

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
  if (t.push === "sent") return "we sent an alert to their phone. No answer yet.";
  if (t.push === "no_device") return "we couldn't alert their phone. Send them the link by WhatsApp or text message below.";
  if (t.push === "failed") return "the alert didn't go through. Send them the link by WhatsApp or text message below.";
  return "asked. No answer yet.";
}

/** The older person's view: who was asked, whether the alert went, and the answer, updating by itself. */
export function AskStatus({ initial, url }: { initial: HolderAskView; url: string }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [offline, setOffline] = useState(false);
  const [trouble, setTrouble] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const answered = v.targets.filter((t) => t.answer);
  const waitingOn = v.targets.filter((t) => t.asked && !t.answer && !t.removed);

  useEffect(() => {
    const started = Date.now();
    let stop = false;
    const tick = async () => {
      if (stop || document.hidden) return;
      if (Date.now() - started > POLL_FOR_MS) return setStopped(true);
      try {
        const r = await fetch(`/api/asks/${v.id}`, { cache: "no-store" });
        setOffline(false);
        if (r.ok) {
          setV(await r.json());
          setTrouble(false);
        } else setTrouble(true);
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
  const fine = answered.find((t) => t.answer === "looks_fine");
  const willCall = answered.find((t) => t.answer === "will_call");
  const yes = answered.find((t) => t.answer === "yes_me");
  const names = v.targets.map((t) => t.name).join(" and ");

  return (
    <div className="grid gap-6">
      <h1 className="text-[2rem] font-bold leading-tight">{v.kind === "is_it_you" ? `You asked ${names}: is it really you?` : v.sent?.kind === "payment" ? "You asked for help with a payment" : "You asked for help with a check"}</h1>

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

      {!notMe && !dont && willCall && (
        <div role="status" className="card border-2 border-ink p-5">
          <p className="text-[1.3rem] font-bold">▲ {willCall.name} will call you.</p>
          <p className="mt-2">Until they do, don&apos;t click, pay or reply.</p>
        </div>
      )}
      {!notMe && !dont && !willCall && fine && (
        <div role="status" className="card border-2 border-ink p-5">
          <p className="text-[1.3rem] font-bold">● {fine.name} thinks it looks fine.</p>
          <p className="mt-2">That&apos;s their view, not a guarantee. Whatever a message says, never share a code or move money because it asks you to.</p>
        </div>
      )}
      {yes && !notMe && (
        <div role="status" className="card border-2 border-ink p-5">
          <p className="text-[1.3rem] font-bold">● {yes.name} says it&apos;s them.</p>
          <p className="mt-2">This came from their account on their own phone. It can&apos;t prove who is on a call with you. If you&apos;re unsure, hang up and call them on the number you already have.</p>
        </div>
      )}
      {v.kind === "is_it_you" && !answered.length && (
        <p className="card border-2 border-accent p-4">While you wait: don&apos;t send money or codes. You can hang up and call {names} on the number you already have.</p>
      )}

      {v.caseRequests.map((c) => (
        <CaseConsentBox
          key={c.targetId}
          askId={v.id}
          request={c}
          onAnswered={(answer) => setV((x) => ({ ...x, caseRequests: x.caseRequests.map((y) => (y.targetId === c.targetId ? { ...y, answer } : y)) }))}
        />
      ))}

      <section aria-labelledby="who-h" className="grid gap-2" aria-live="polite">
        <h2 id="who-h" className="text-[1.4rem] font-bold">
          {answered.length ? "Answers" : "Waiting for an answer"}
        </h2>
        <ul className="grid gap-2">
          {v.targets.map((t, i) => (
            <li key={i} className={`card p-4 ${t.answer === "dont" || t.answer === "not_me" ? "border-2 border-danger" : t.answer ? "border-2 border-ink" : ""}`}>
              <span className="font-bold">{t.name}:</span> {line(t)}
            </li>
          ))}
        </ul>
        {!answered.length && !v.gaveUp && !stopped && <p>This page updates by itself. You can leave it open.</p>}
        {stopped && <p role="status">This page has stopped updating. Pull down or reload to see new answers.</p>}
        {trouble && !offline && <p role="status">We couldn&apos;t check for answers just now. We&apos;ll keep trying.</p>}
        {offline && <p role="status">You&apos;re offline. Answers will appear when you&apos;re connected again.</p>}
      </section>

      {v.kind === "is_it_you" && !yes && (
        <p className="card p-4">
          A &ldquo;Yes&rdquo; proves the answer came from their HoldLine account on their own phone. It doesn&apos;t prove who is on the phone with you. If in doubt, hang up and
          call them on the number you already have.
        </p>
      )}

      {v.gaveUp && !answered.length && (
        <section aria-labelledby="route-h" className="card grid gap-2 border-2 border-accent p-5">
          <h2 id="route-h" className="text-[1.3rem] font-bold">Nobody has answered yet</h2>
          <p>Don&apos;t wait for them, and don&apos;t click, pay or reply yet.</p>
          {v.kind === "is_it_you" ? (
            <ul className="grid list-disc gap-1 pl-6">
              <li>Hang up, then call {names} on the number you already have.</li>
              <li>Don&apos;t send money or codes to anyone who called or messaged you.</li>
              <li>If you&apos;ve already paid or shared details, go to Help now.</li>
            </ul>
          ) : (
          <ul className="grid list-disc gap-1 pl-6">
            <li>Contact the organisation another way: the number on the back of your card or on a statement, or their website typed in yourself.</li>
            <li>If it says it&apos;s a family member, call them on the number you already have.</li>
            <li>If you&apos;ve already paid or shared details, go to Help now.</li>
          </ul>
          )}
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
          <button type="button" className="btn btn-quiet btn-big justify-self-start" onClick={() => setConfirm(true)}>
            Delete this request
          </button>
        ) : (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="btn btn-quiet btn-big"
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
            <button type="button" className="btn btn-primary btn-big" onClick={() => setConfirm(false)}>
              Keep it
            </button>
          </div>
        )}
        <p className="text-ink-soft">It&apos;s deleted automatically after 30 days.</p>
      </div>
    </div>
  );
}

/** The older person decides, on their own phone, whether someone may keep what they sent. */
function CaseConsentBox({ askId, request, onAnswered }: { askId: string; request: CaseRequest; onAnswered: (a: "yes" | "no") => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const answer = (a: "yes" | "no") =>
    start(async () => {
      setError(null);
      const r = await answerCaseRequestAction(askId, request.targetId, a).catch(() => ({ ok: false as const, error: "That didn't work. Please try again." }));
      if (!r.ok) return setError(r.error);
      onAnswered(a);
      setDone(a === "yes" ? `Thank you. ${request.name} can now keep it.` : `${request.name} won't keep it. You don't need to explain.`);
    });
  return (
    <section aria-labelledby={`cc-${request.targetId}`} className="card grid gap-3 border-2 border-ink p-5">
      <h2 id={`cc-${request.targetId}`} className="text-[1.4rem] font-bold leading-snug">
        {request.name} would like to keep what you sent, to help you with it
      </h2>
      <p>
        If you say yes, {request.name} can save what you sent in a private file on HoldLine. Only {request.name} and people they invite can see it. You can say no.
      </p>
      {request.answer && !done && <p className="font-semibold">You said {request.answer === "yes" ? "yes" : "no"}. You can change your mind here. If they&apos;ve already saved it, ask them to delete it.</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary btn-big" disabled={pending} onClick={() => answer("yes")}>
          Yes, they can keep it
        </button>
        <button type="button" className="btn btn-quiet btn-big" disabled={pending} onClick={() => answer("no")}>
          No
        </button>
      </div>
      {done && <p role="status">{done}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
