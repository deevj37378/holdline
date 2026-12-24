"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { checkPaymentAction, type CheckReply } from "@/app/check/actions";
import { callMeAction } from "@/app/people/actions";
import { ResultView } from "@/app/check/ResultView";
import { AskBox, type AskPerson } from "@/app/check/AskBox";
import { ReportIt } from "@/app/check/ReportIt";
import { RemindMe } from "./RemindMe";
import { useT } from "@/components/LangProvider";
import type { CheckView } from "@/lib/check/present";
import {
  ASKER,
  ASKER_LABELS,
  FOLLOW_UP_QUESTIONS,
  METHOD,
  METHOD_LABELS,
  nextFollowUp,
  PAYEE,
  PAYEE_LABELS,
  paySummary,
  PURPOSE,
  PURPOSE_LABELS,
  type FollowUp,
  type PayAnswers,
  type Ynu,
} from "@/lib/pay/questions";

type Step = "payee" | "amount" | "method" | "purpose" | "asker" | "website" | FollowUp;
const MAIN: Step[] = ["payee", "amount", "method", "purpose", "asker", "website"];

const CANT_STOP = "HoldLine can't stop a payment. Only your bank can.";

/** "I'm about to pay someone": one question per screen. Nothing is saved; the answers are checked once. */
export function PayFlow({ people, vapidKey }: { people: AskPerson[]; vapidKey: string | null }) {
  const [steps, setSteps] = useState<Step[]>(["payee"]);
  const [a, setA] = useState<Partial<PayAnswers>>({ amount: "", website: "" });
  const [quiet, setQuiet] = useState(false);
  const [view, setView] = useState<CheckView | null>(null);
  const [shown, setShown] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const t = useT();
  const step = steps[steps.length - 1];

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    box.current?.querySelector<HTMLElement>("legend, h1, h2")?.focus();
  }, [steps.length, view, shown]);

  function go(patch: Partial<PayAnswers>) {
    const merged = { ...a, ...patch };
    setA(merged);
    setError(null);
    if (patch.onPhone === "yes") setQuiet(true);
    const i = MAIN.indexOf(step);
    if (i >= 0 && i < MAIN.length - 1) return setSteps([...steps, MAIN[i + 1]]);
    const next = nextFollowUp(merged);
    if (next) return setSteps([...steps, next]);
    start(async () => {
      let r: CheckReply;
      try {
        r = await checkPaymentAction(merged);
      } catch {
        r = { ok: false, error: navigator.onLine ? "The check didn't finish. Please try again." : "You're offline, so nothing could be checked. Try again when you're connected." };
      }
      if (r.ok) setView(r.view);
      else setError(r.error);
    });
  }

  function back() {
    if (steps.length <= 1) return;
    const prev = steps.slice(0, -1);
    // Forget the answer to the question we're leaving, so follow-ups are chosen again.
    const leaving = steps[steps.length - 2];
    const copy = { ...a };
    if (!MAIN.includes(leaving)) delete copy[leaving as FollowUp];
    setA(copy);
    setSteps(prev);
    setError(null);
  }

  function restart() {
    setSteps(["payee"]);
    setA({ amount: "", website: "" });
    setView(null);
    setShown(false);
    setQuiet(false);
  }

  const big = (label: string, onClick: () => void, key?: string) => (
    <button key={key ?? label} type="button" className="btn btn-quiet btn-big justify-start text-left" onClick={onClick} disabled={pending}>
      {t(label)}
    </button>
  );
  const legend = (text: string) => (
    <legend tabIndex={-1} className="mb-3 text-[1.75rem] font-bold leading-snug outline-none">
      {t(text)}
    </legend>
  );
  const ynu = (k: FollowUp) => (
    <fieldset className="grid min-w-0 gap-3">
      {legend(FOLLOW_UP_QUESTIONS[k])}
      {(["yes", "no", "not_sure"] as Ynu[]).map((v) => big(v === "yes" ? "Yes" : v === "no" ? "No" : "I'm not sure", () => go({ [k]: v }), v))}
    </fieldset>
  );

  if (view && quiet && !shown)
    return (
      <div ref={box} className="large-type grid gap-5">
        <h1 tabIndex={-1} className="text-[2rem] font-bold leading-tight outline-none">
          {t("You don't have to decide now.")}
        </h1>
        <p>{t("It's fine to say: “I'll call you back once I've spoken to my family.” Then end the call.")}</p>
        <CallMe people={people} />
        <button type="button" className="btn btn-quiet btn-big justify-self-start" onClick={() => setShown(true)}>
          {t("Show me what HoldLine found")}
        </button>
        <p className="text-ink-soft">{t(CANT_STOP)}</p>
      </div>
    );

  if (view)
    return (
      <div ref={box} className="grid gap-6">
        <ResultView view={view} />
        <p className="card border-line bg-sunk p-4 font-semibold">{t(CANT_STOP)} {t("If you've already paid, call your bank now on the number on the back of your card.")}</p>
        <AskBox people={people} view={view} text={paySummary(a as PayAnswers, t)} kind="payment" />
        <RemindMe vapidKey={vapidKey} />
        {view.result === "stop" && <ReportIt />}
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-quiet btn-big" onClick={restart}>
            {t("Check another payment")}
          </button>
          <Link href="/emergency?paid=1" className="btn btn-quiet btn-big">
            {t("I've already paid")}
          </Link>
        </div>
      </div>
    );

  const main = MAIN.indexOf(step);
  return (
    <div ref={box} className="large-type grid gap-5">
      <h1 className="text-[1.5rem] font-bold">{t("Before you pay")}</h1>
      {!quiet ? (
        <button type="button" className="btn btn-quiet btn-big justify-start text-left" onClick={() => setQuiet(true)}>
          {t("Someone is on the phone with me, or can see my screen")}
        </button>
      ) : (
        <p className="card p-3" role="status">
          {t("We'll show a calm screen first, so you can end the call. You can carry on answering.")}
        </p>
      )}
      <p className="text-ink-soft">{main >= 0 ? t("Question {n} of {of}", { n: main + 1, of: MAIN.length }) : t("A few more questions")}</p>

      {step === "payee" && (
        <fieldset className="grid min-w-0 gap-3">
          {legend("Who is the money going to?")}
          {PAYEE.map((k) => big(PAYEE_LABELS[k], () => go({ payee: k }), k))}
        </fieldset>
      )}
      {step === "amount" && (
        <form method="post"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            go({});
          }}
        >
          <fieldset className="grid min-w-0 gap-3">
            {legend("How much is it?")}
            <label htmlFor="pay-amount" className="text-ink-soft">
              {t("Type it the way you would say it, for example 250 or £1,500. This only goes to people you choose to ask.")}
            </label>
            <input
              id="pay-amount"
              className="field text-[1.25rem]"
              inputMode="text"
              autoComplete="off"
              maxLength={40}
              value={a.amount ?? ""}
              onChange={(e) => setA({ ...a, amount: e.target.value })}
            />
            <button type="submit" className="btn btn-primary btn-big justify-self-start" disabled={pending}>
              {t("Next")}
            </button>
            {big("I'm not sure", () => go({ amount: "" }), "amount-unsure")}
          </fieldset>
        </form>
      )}
      {step === "method" && (
        <fieldset className="grid min-w-0 gap-3">
          {legend("How will you pay?")}
          {METHOD.map((k) => big(METHOD_LABELS[k], () => go({ method: k }), k))}
        </fieldset>
      )}
      {step === "purpose" && (
        <fieldset className="grid min-w-0 gap-3">
          {legend("What is it for?")}
          {PURPOSE.map((k) => big(PURPOSE_LABELS[k], () => go({ purpose: k }), k))}
        </fieldset>
      )}
      {step === "asker" && (
        <fieldset className="grid min-w-0 gap-3">
          {legend("Who asked you to pay?")}
          {ASKER.map((k) => big(ASKER_LABELS[k], () => go({ asker: k }), k))}
        </fieldset>
      )}
      {step === "website" && (
        <form method="post"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            go({});
          }}
        >
          <fieldset className="grid min-w-0 gap-3">
            {legend("Were you given a website for this?")}
            <label htmlFor="pay-site" className="text-ink-soft">
              {t("Type or paste it, and we'll check it without opening it.")}
            </label>
            <input
              id="pay-site"
              className="field text-[1.25rem]"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              maxLength={500}
              value={a.website ?? ""}
              onChange={(e) => setA({ ...a, website: e.target.value })}
            />
            <button type="submit" className="btn btn-primary btn-big justify-self-start" disabled={pending || !a.website?.trim()}>
              {t("Next")}
            </button>
            {big("No website", () => go({ website: "" }), "no-site")}
            {big("I'm not sure", () => go({ website: "" }), "site-unsure")}
          </fieldset>
        </form>
      )}
      {(["contactedFirst", "gaveDetails", "detailsChanged", "secret", "onPhone", "metInPerson"] as FollowUp[]).includes(step as FollowUp) && ynu(step as FollowUp)}

      {pending && <p role="status">{t("Checking your answers…")}</p>}
      {error && (
        <p role="alert" className="card border-danger bg-danger-bg p-4 text-danger">
          {t(error)}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {steps.length > 1 && (
          <button type="button" className="btn btn-quiet" onClick={back} disabled={pending}>
            {t("Back")}
          </button>
        )}
        <Link href="/" className="btn btn-quiet">
          {t("Cancel")}
        </Link>
      </div>
    </div>
  );
}

/** "Call me, please": tells their people to ring, without saying why. */
function CallMe({ people }: { people: AskPerson[] }) {
  const t = useT();
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!people.length)
    return (
      <p>
        {t("You can also call someone you trust yourself.")}{" "}
        <Link href="/people" className="font-semibold">
          {t("Add someone to HoldLine so one tap asks them to ring you.")}
        </Link>
      </p>
    );
  return (
    <div className="grid gap-2">
      <button
        type="button"
        className="btn btn-primary btn-big justify-self-start"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await callMeAction().catch(() => ({ ok: false as const, error: "It couldn't be sent. Check your connection and try again." }));
            if (!r.ok) return setMsg(t(r.error));
            const sent = r.told.filter((x) => x.status === "sent").map((x) => x.name);
            setMsg(sent.length ? t("Asked to call you: {names}.", { names: sent.join(", ") }) : t("The alert couldn't reach anyone. Please call someone you trust yourself."));
          })
        }
      >
        {t("Call me, please")}
      </button>
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
