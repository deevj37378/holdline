"use client";

import { useState, useTransition } from "react";
import { answerAction } from "@/app/people/actions";
import { useT } from "@/components/LangProvider";

const CHECK = [
  { v: "looks_fine", label: "Looks fine to me" },
  { v: "dont", label: "Don't do it" },
  { v: "will_call", label: "I'll call you" },
] as const;
const YOU = [
  { v: "yes_me", label: "Yes, it's me" },
  { v: "not_me", label: "No, it isn't me" },
] as const;

export function AnswerButtons({ askId, kind, current, holderName }: { askId: string; kind: "check" | "is_it_you"; current: string | null; holderName: string }) {
  const [answer, setAnswer] = useState(current);
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const opts = kind === "check" ? CHECK : YOU;
  const chosen = opts.find((o) => o.v === answer);
  return (
    <section aria-labelledby="ans-h" className="grid gap-3">
      <h2 id="ans-h" className="text-[1.4rem] font-bold">
        {chosen ? t("Your answer") : kind === "check" ? t("What do you think?") : t("Your answer")}
      </h2>
      {chosen && (
        <p role="status" className="card border-2 border-ok p-4 font-semibold">
          ✓ {t("Sent: “{answer}”. {name} can see it now.", { answer: t(chosen.label), name: holderName })}
          {answer === "will_call" && ` ${t("Call them as soon as you can, on the number you already have.")}`}
          {answer === "not_me" && ` ${t("If you can, call {name} now on the number you already have.", { name: holderName })}`}
        </p>
      )}
      <div className="grid gap-3">
        {opts.map((o) => (
          <button
            key={o.v}
            type="button"
            aria-pressed={answer === o.v}
            className={`btn btn-big justify-start text-left ${answer === o.v ? "btn-primary" : "btn-quiet"}`}
            disabled={pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const r = await answerAction(askId, o.v);
                if (!r.ok) return setError(r.error);
                setAnswer(o.v);
              })
            }
          >
            {t(o.label)}
          </button>
        ))}
      </div>
      {chosen && <p className="text-ink-soft">{t("You can change your answer.")}</p>}
      {error && (
        <p role="alert" className="text-danger">
          {t(error)}
        </p>
      )}
    </section>
  );
}
