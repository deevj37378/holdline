"use client";

import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import { checkTogetherAction } from "../actions";
import { nextQuestion, type Answer } from "@/lib/together/questions";

type Stage = "intro" | "watch" | "quiet" | "question" | "review" | "sent" | "private";

const noop = () => () => {};
const hasRecognition = () => {
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
};

/**
 * Everything stays in this browser tab until the person chooses to share.
 * Keeping it private sends nothing and clears the answers.
 */
export function CheckTogether({ token, asker, name, notes }: { token: string; asker: string; name: string; notes: { by: string; text: string }[] }) {
  const [stage, setStage] = useState<Stage>("watch");
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const voice = useSyncExternalStore(noop, hasRecognition, () => false);
  const recRef = useRef<{ stop: () => void } | null>(null);
  const [listening, setListening] = useState(false);
  const q = nextQuestion(answers);

  function listen() {
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const C = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!C) return;
    if (listening) return recRef.current?.stop();
    const r = new C();
    r.lang = navigator.language || "en";
    r.interimResults = false;
    const before = draft;
    r.onresult = (e) => setDraft((before ? before + " " : "") + Array.from(e.results).map((x) => x[0].transcript).join(" "));
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    recRef.current = r;
    setListening(true);
    r.start();
  }

  const big = "large-type grid gap-6";

  if (stage === "intro")
    return (
      <div className={big}>
        <h1 className="text-[2rem] font-bold leading-snug">Hello {name}.</h1>
        <p>{asker} asked if you would look at this together:</p>
        <p className="rounded-xl bg-surface p-4 font-semibold">&ldquo;Can we look at this payment together? You decide what to share.&rdquo;</p>
        <p>There are up to five short questions. You can type or speak your answers. Nothing is sent unless you choose to send it at the end. You don&apos;t have to answer anything, and if anyone is pressuring you to, you can just close this page.</p>
        {notes.length > 0 ? (
          <div className="rounded-xl bg-sunk p-4 text-[1.1rem]">
            <p className="font-semibold">{asker} has written a few things down. These are the ones {asker} chose to share with you:</p>
            <ul className="mt-2 grid list-disc gap-1 pl-6">
              {notes.map((n, i) => (
                <li key={i}>
                  {n.text} <span className="text-ink-soft">({n.by})</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-[1.1rem] text-ink-soft">{asker} has been keeping notes to help. You&apos;ll only ever see the ones {asker} chooses to share with you.</p>
        )}
        <button type="button" className="btn btn-primary min-h-16 justify-self-start text-[1.2rem]" onClick={() => setStage("question")}>
          Start
        </button>
      </div>
    );

  if (stage === "watch")
    return (
      <div className={big}>
        <p className="text-ink-soft">Hello {name}. Before we start</p>
        <h1 className="text-[1.9rem] font-bold leading-snug">Is someone on the phone with you now, or able to see your screen?</h1>
        <div className="grid gap-3">
          <button type="button" className="btn btn-primary min-h-16 text-[1.2rem]" onClick={() => setStage("quiet")}>
            Yes
          </button>
          <button type="button" className="btn btn-primary min-h-16 text-[1.2rem]" onClick={() => setStage("intro")}>
            No
          </button>
          <button type="button" className="btn btn-quiet min-h-16 text-[1.2rem]" onClick={() => setStage("quiet")}>
            I&apos;m not sure
          </button>
        </div>
      </div>
    );

  if (stage === "quiet")
    // Plain and truthful, with nothing that would alarm someone watching.
    return (
      <div className={big}>
        <h1 className="text-[1.9rem] font-bold">That&apos;s fine.</h1>
        <p>You can finish this later. Call someone you trust from another phone.</p>
        <p className="text-[1.1rem] text-ink-soft">This link will still work later.</p>
        <button type="button" className="btn btn-quiet min-h-16 justify-self-start text-[1.2rem]" onClick={() => setStage("watch")}>
          Start again
        </button>
      </div>
    );

  if (stage === "question" && q)
    return (
      <div className={big}>
        <p className="text-ink-soft">
          Question {answers.length + 1} · up to 5
        </p>
        <label className="grid gap-3">
          <span className="text-[1.9rem] font-bold leading-snug">{q}</span>
          <textarea className="field min-h-40 text-[1.25rem]" rows={5} maxLength={2000} value={draft} onChange={(e) => setDraft(e.target.value)} />
        </label>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-primary min-h-16 text-[1.2rem]"
            onClick={() => {
              const next = [...answers, { q, a: draft.trim() }];
              setAnswers(next);
              setDraft("");
              if (!nextQuestion(next)) setStage("review");
            }}
          >
            {draft.trim() ? "Next" : "Skip this one"}
          </button>
          {voice && (
            <button type="button" className="btn btn-quiet min-h-16 text-[1.2rem]" onClick={listen} aria-pressed={listening}>
              {listening ? "Stop listening" : "Speak my answer"}
            </button>
          )}
          {answers.length > 0 && (
            <button type="button" className="btn btn-quiet min-h-16 text-[1.2rem]" onClick={() => setStage("review")}>
              Finish now
            </button>
          )}
        </div>
      </div>
    );

  if (stage === "review")
    return (
      <div className={big}>
        <h1 className="text-[1.9rem] font-bold">Your answers</h1>
        {answers.filter((a) => a.a).length === 0 ? (
          <p>You didn&apos;t write any answers. That&apos;s fine.</p>
        ) : (
          <dl className="grid gap-4">
            {answers
              .filter((a) => a.a)
              .map((a, i) => (
                <div key={i} className="rounded-xl bg-surface p-4">
                  <dt className="text-[1.05rem] text-ink-soft">{a.q}</dt>
                  <dd className="mt-1 whitespace-pre-line">{a.a}</dd>
                </div>
              ))}
          </dl>
        )}
        <p className="font-semibold">What would you like to do? Nothing has been sent yet.</p>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="grid gap-3">
          {answers.some((a) => a.a) && (
            <button
              type="button"
              disabled={pending}
              className="btn btn-primary min-h-16 text-[1.2rem]"
              onClick={() =>
                start(async () => {
                  const r = await checkTogetherAction(token, "shared", answers);
                  if (r.ok) setStage("sent");
                  else setError("That didn't go through. The link may have been turned off.");
                })
              }
            >
              Share my answers with {asker}
            </button>
          )}
          <button
            type="button"
            disabled={pending}
            className="btn btn-primary min-h-16 text-[1.2rem]"
            onClick={() =>
              start(async () => {
                const r = await checkTogetherAction(token, "call_only", []);
                if (r.ok) {
                  setAnswers([]);
                  setStage("sent");
                } else setError("That didn't go through. The link may have been turned off.");
              })
            }
          >
            Just tell {asker} I&apos;d like a call
          </button>
          <button
            type="button"
            disabled={pending}
            className="btn btn-quiet min-h-16 text-[1.2rem]"
            onClick={() => {
              setAnswers([]);
              setStage("private");
            }}
          >
            Keep this private
          </button>
        </div>
      </div>
    );

  if (stage === "private")
    return (
      <div className={big}>
        <h1 className="text-[1.9rem] font-bold">Nothing was sent.</h1>
        <p>Your answers have been cleared from this page. You can close it now, or open this link again within 7 days if you change your mind.</p>
      </div>
    );

  return (
    <div className={big}>
      <h1 className="text-[1.9rem] font-bold">Thank you.</h1>
      <p>{asker} will see what you chose to send. It&apos;s still your decision what happens next.</p>
    </div>
  );
}

type SR = {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};
