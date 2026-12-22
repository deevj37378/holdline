"use client";
import { useState, useTransition } from "react";
import { answerAction } from "../actions";

export function PeopleCheckAnswer({ token, asker, recipient, question }: { token: string; asker: string; recipient: string; question: string }) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState<null | "ok" | "fail">(null);
  if (done === "ok") return <p className="large-type">Thank you. {asker} will see your answer.</p>;
  return (
    <div className="large-type grid gap-6">
      <div>
        <p className="text-ink-soft">Hello {recipient}. {asker} is asking you one question:</p>
        <h1 className="mt-2 text-[1.9rem] font-bold leading-snug">{question}</h1>
      </div>
      <div className="grid gap-3">
        {(
          [
            ["yes", "Yes, that's true"],
            ["no", "No, that's not true"],
            ["call_me", `Call me, ${asker}`],
          ] as const
        ).map(([v, l]) => (
          <button
            key={v}
            type="button"
            disabled={pending}
            className={v === "call_me" ? "btn btn-quiet min-h-16 text-[1.2rem]" : "btn btn-primary min-h-16 text-[1.2rem]"}
            onClick={() => start(async () => setDone((await answerAction(token, v)).ok ? "ok" : "fail"))}
          >
            {l}
          </button>
        ))}
      </div>
      {done === "fail" && <p role="alert" className="text-danger">That didn&apos;t go through. The link may have been used already or turned off.</p>}
      <p className="text-[1rem] text-ink-soft">Only your answer is sent. Nothing else about you is collected.</p>
    </div>
  );
}
