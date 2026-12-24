"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { checkCallAction, type CheckReply } from "./actions";
import { ASK_LABELS, ASKS, CALLER_LABELS, CALLER_TYPES, type CallAnswers } from "@/lib/check/call";
import { useT } from "@/components/LangProvider";

type Step = 0 | 1 | 2 | 3 | 4;

/** Five short questions, one per screen. */
export function CallQuestions({ onCancel, onResult, error }: { onCancel: () => void; onResult: (r: CheckReply) => void; error: string | null }) {
  const [step, setStep] = useState<Step>(0);
  const [a, setA] = useState<Partial<CallAnswers>>({ asked: [] });
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const t = useT();
  const first = useRef(true);
  // Move focus to each new question, so keyboard and screen-reader users don't start from the top.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    box.current?.querySelector<HTMLElement>("legend")?.focus();
  }, [step]);

  const next = (patch: Partial<CallAnswers>) => {
    const merged = { ...a, ...patch };
    setA(merged);
    if (step < 4) setStep((step + 1) as Step);
    else start(async () => onResult(await checkCallAction(merged)));
  };

  const choice = (label: string, onClick: () => void, key?: string) => (
    <button key={key ?? label} type="button" className="btn btn-quiet btn-big justify-start text-left" onClick={onClick} disabled={pending}>
      {t(label)}
    </button>
  );

  return (
    <div ref={box} className="large-type grid gap-5">
      <p className="text-ink-soft">
        {t("Someone called me · Question {n} of 5", { n: step + 1 })}
      </p>
      {step === 0 && (
        <fieldset className="grid gap-3">
          <legend tabIndex={-1} className="mb-3 text-[1.75rem] font-bold leading-snug outline-none">{t("Who did they say they were?")}</legend>
          {CALLER_TYPES.map((c) => choice(CALLER_LABELS[c], () => next({ caller: c }), c))}
        </fieldset>
      )}
      {step === 1 && (
        <fieldset className="grid gap-3">
          <legend tabIndex={-1} className="mb-3 text-[1.75rem] font-bold leading-snug outline-none">{t("What did they ask you for? Choose all that apply.")}</legend>
          {ASKS.map((k) => (
            <label key={k} className="choice">
              <input
                type="checkbox"
                className="h-6 w-6"
                checked={a.asked?.includes(k) ?? false}
                onChange={(e) => {
                  const cur = new Set(a.asked);
                  if (e.target.checked) {
                    if (k === "nothing") cur.clear();
                    else cur.delete("nothing");
                    cur.add(k);
                  } else cur.delete(k);
                  setA({ ...a, asked: [...cur] });
                }}
              />
              {t(ASK_LABELS[k])}
            </label>
          ))}
          <button type="button" className="btn btn-primary btn-big justify-self-start" disabled={!a.asked?.length} onClick={() => next({})}>
            {t("Next")}
          </button>
        </fieldset>
      )}
      {step === 2 && (
        <fieldset className="grid gap-3">
          <legend tabIndex={-1} className="mb-3 text-[1.75rem] font-bold leading-snug outline-none">{t("Did they ask you to keep it secret, or not to tell your bank or family?")}</legend>
          {choice("Yes", () => next({ secret: "yes" }))}
          {choice("No", () => next({ secret: "no" }))}
          {choice("I'm not sure", () => next({ secret: "not_sure" }))}
        </fieldset>
      )}
      {step === 3 && (
        <fieldset className="grid gap-3">
          <legend tabIndex={-1} className="mb-3 text-[1.75rem] font-bold leading-snug outline-none">{t("Did they warn that something bad would happen if you didn't act quickly?")}</legend>
          {choice("Yes", () => next({ threat: "yes" }))}
          {choice("No", () => next({ threat: "no" }))}
          {choice("I'm not sure", () => next({ threat: "not_sure" }))}
        </fieldset>
      )}
      {step === 4 && (
        <fieldset className="grid gap-3">
          <legend tabIndex={-1} className="mb-3 text-[1.75rem] font-bold leading-snug outline-none">{t("Who made the call?")}</legend>
          {choice("They called me", () => next({ whoCalled: "they_called" }))}
          {choice("I called them, on a number I found myself", () => next({ whoCalled: "i_called" }))}
          {choice("I'm not sure", () => next({ whoCalled: "not_sure" }))}
        </fieldset>
      )}
      {pending && <p role="status">{t("Checking your answers…")}</p>}
      {error && (
        <p role="alert" className="card border-danger bg-danger-bg p-4 text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {step > 0 && (
          <button type="button" className="btn btn-quiet" onClick={() => setStep((step - 1) as Step)} disabled={pending}>
            {t("Back")}
          </button>
        )}
        <button type="button" className="btn btn-quiet" onClick={onCancel} disabled={pending}>
          {t("Cancel")}
        </button>
      </div>
    </div>
  );
}
