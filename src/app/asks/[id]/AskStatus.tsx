"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { CaseRequest, HolderAskView, TargetStatus } from "@/lib/people/asks";
import { ShareBox } from "@/components/ShareBox";
import { answerCaseRequestAction, deleteAskAction } from "@/app/people/actions";
import { useT } from "@/components/LangProvider";
import type { T } from "@/lib/i18n/core";

const WORDS: Record<string, string> = {
  looks_fine: "Looks fine to me",
  dont: "Don't do it",
  will_call: "I'll call you",
  yes_me: "Yes, it's me",
  not_me: "No, it isn't me",
};
const POLL_MS = 4000;
const POLL_FOR_MS = 45 * 60_000;

function line(x: TargetStatus, t: T): string {
  if (x.removed) return t("no longer one of your people");
  if (x.answer) return t("answered “{answer}”", { answer: t(WORDS[x.answer]) });
  if (!x.asked) return t("will be asked if nobody answers within 10 minutes");
  if (x.push === "sent") return t("we sent an alert to their phone. No answer yet.");
  if (x.push === "no_device") return t("we couldn't alert their phone. Send them the link by WhatsApp or text message below.");
  if (x.push === "failed") return t("the alert didn't go through. Send them the link by WhatsApp or text message below.");
  return t("asked. No answer yet.");
}

/** The older person's view: who was asked, whether the alert went, and the answer, updating by itself. */
export function AskStatus({ initial, url }: { initial: HolderAskView; url: string }) {
  const router = useRouter();
  const t = useT();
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
  const names = v.targets.map((x) => x.name).join(", ");

  return (
    <div className="grid gap-6">
      <h1 className="text-[2rem] font-bold leading-tight">{v.kind === "is_it_you" ? t("You asked {names}: is it really you?", { names }) : v.sent?.kind === "payment" ? t("You asked for help with a payment") : t("You asked for help with a check")}</h1>

      {v.sent && (
        <details className="card p-4">
          <summary className="cursor-pointer font-semibold">{t("What you sent: {heading}", { heading: v.sent.heading })}</summary>
          <ul className="mt-2 grid list-disc gap-1 pl-6">
            {v.sent.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </details>
      )}

      {notMe && (
        <div role="alert" className="card border-2 border-danger bg-danger-bg p-5">
          <p className="text-[1.4rem] font-bold text-danger">■ {t("{name} says it isn't them.", { name: answered.find((x) => x.answer === "not_me")?.name ?? "" })}</p>
          <p className="mt-2">{t("Hang up or stop replying now. Don't send money, codes or details. Then call them on the number you already have.")}</p>
        </div>
      )}
      {dont && !notMe && (
        <div role="alert" className="card border-2 border-danger bg-danger-bg p-5">
          <p className="text-[1.4rem] font-bold text-danger">■ {t("{name} says: Don't do it.", { name: answered.find((x) => x.answer === "dont")?.name ?? "" })}</p>
          <p className="mt-2">{t("Don't click, pay or reply. If you're worried it might be real, contact the organisation using a number you already trust.")}</p>
        </div>
      )}

      {!notMe && !dont && willCall && (
        <div role="status" className="card border-2 border-ink p-5">
          <p className="text-[1.3rem] font-bold">▲ {t("{name} will call you.", { name: willCall.name })}</p>
          <p className="mt-2">{t("Until they do, don't click, pay or reply.")}</p>
        </div>
      )}
      {!notMe && !dont && !willCall && fine && (
        <div role="status" className="card border-2 border-ink p-5">
          <p className="text-[1.3rem] font-bold">● {t("{name} thinks it looks fine.", { name: fine.name })}</p>
          <p className="mt-2">{t("That's their view, not a guarantee. Whatever a message says, never share a code or move money because it asks you to.")}</p>
        </div>
      )}
      {yes && !notMe && (
        <div role="status" className="card border-2 border-ink p-5">
          <p className="text-[1.3rem] font-bold">● {t("{name} says it's them.", { name: yes.name })}</p>
          <p className="mt-2">{t("This came from their account on their own phone. It can't prove who is on a call with you. If you're unsure, hang up and call them on the number you already have.")}</p>
        </div>
      )}
      {v.kind === "is_it_you" && !answered.length && (
        <p className="card border-2 border-accent p-4">{t("While you wait: don't send money or codes. You can hang up and call {names} on the number you already have.", { names })}</p>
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
          {answered.length ? t("Answers") : t("Waiting for an answer")}
        </h2>
        <ul className="grid gap-2">
          {v.targets.map((x, i) => (
            <li key={i} className={`card p-4 ${x.answer === "dont" || x.answer === "not_me" ? "border-2 border-danger" : x.answer ? "border-2 border-ink" : ""}`}>
              <span className="font-bold">{x.name}:</span> {line(x, t)}
            </li>
          ))}
        </ul>
        {!answered.length && !v.gaveUp && !stopped && <p>{t("This page updates by itself. You can leave it open.")}</p>}
        {stopped && <p role="status">{t("This page has stopped updating. Pull down or reload to see new answers.")}</p>}
        {trouble && !offline && <p role="status">{t("We couldn't check for answers just now. We'll keep trying.")}</p>}
        {offline && <p role="status">{t("You're offline. Answers will appear when you're connected again.")}</p>}
      </section>

      {v.kind === "is_it_you" && !yes && (
        <p className="card p-4">
          {t("A “Yes” proves the answer came from their HoldLine account on their own phone. It doesn't prove who is on the phone with you. If in doubt, hang up and call them on the number you already have.")}
        </p>
      )}

      {v.gaveUp && !answered.length && (
        <section aria-labelledby="route-h" className="card grid gap-2 border-2 border-accent p-5">
          <h2 id="route-h" className="text-[1.3rem] font-bold">{t("Nobody has answered yet")}</h2>
          <p>{t("Don't wait for them, and don't click, pay or reply yet.")}</p>
          {v.kind === "is_it_you" ? (
            <ul className="grid list-disc gap-1 pl-6">
              <li>{t("Hang up, then call {names} on the number you already have.", { names })}</li>
              <li>{t("Don't send money or codes to anyone who called or messaged you.")}</li>
              <li>{t("If you've already paid or shared details, go to Help now.")}</li>
            </ul>
          ) : (
          <ul className="grid list-disc gap-1 pl-6">
            <li>{t("Contact the organisation another way: the number on the back of your card or on a statement, or their website typed in yourself.")}</li>
            <li>{t("If it says it's a family member, call them on the number you already have.")}</li>
            <li>{t("If you've already paid or shared details, go to Help now.")}</li>
          </ul>
          )}
        </section>
      )}

      {waitingOn.length > 0 && !answered.length && (
        <ShareBox
          message={`${t("Could you look at something for me on HoldLine?")} ${url}`}
          url={url}
          note={t("Send this to {names} another way.", { names: waitingOn.map((x) => x.name).join(", ") })}
          terms={t("Only the people you asked can open it, on the phone where they accepted your invitation.")}
        />
      )}

      <div className="grid gap-2">
        {!confirm ? (
          <button type="button" className="btn btn-quiet btn-big justify-self-start" onClick={() => setConfirm(true)}>
            {t("Delete this request")}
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
              {t("Yes, delete it")}
            </button>
            <button type="button" className="btn btn-primary btn-big" onClick={() => setConfirm(false)}>
              {t("Keep it")}
            </button>
          </div>
        )}
        <p className="text-ink-soft">{t("It's deleted automatically after 30 days.")}</p>
      </div>
    </div>
  );
}

/** The older person decides, on their own phone, whether someone may keep what they sent. */
function CaseConsentBox({ askId, request, onAnswered }: { askId: string; request: CaseRequest; onAnswered: (a: "yes" | "no") => void }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const answer = (a: "yes" | "no") =>
    start(async () => {
      setError(null);
      const r = await answerCaseRequestAction(askId, request.targetId, a).catch(() => ({ ok: false as const, error: "That didn't work. Please try again." }));
      if (!r.ok) return setError(t(r.error));
      onAnswered(a);
      setDone(a === "yes" ? t("Thank you. {name} can now keep it.", { name: request.name }) : t("{name} won't keep it. You don't need to explain.", { name: request.name }));
    });
  return (
    <section aria-labelledby={`cc-${request.targetId}`} className="card grid gap-3 border-2 border-ink p-5">
      <h2 id={`cc-${request.targetId}`} className="text-[1.4rem] font-bold leading-snug">
        {t("{name} would like to keep what you sent, to help you with it", { name: request.name })}
      </h2>
      <p>
        {t("If you say yes, {name} can save what you sent in a private file on HoldLine. Only {name} and people they invite can see it. You can say no.", { name: request.name })}
      </p>
      {request.answer && !done && <p className="font-semibold">{request.answer === "yes" ? t("You said yes.") : t("You said no.")} {t("You can change your mind here. If they've already saved it, ask them to delete it.")}</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary btn-big" disabled={pending} onClick={() => answer("yes")}>
          {t("Yes, they can keep it")}
        </button>
        <button type="button" className="btn btn-quiet btn-big" disabled={pending} onClick={() => answer("no")}>
          {t("No")}
        </button>
      </div>
      {done && <p role="status">{done}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
