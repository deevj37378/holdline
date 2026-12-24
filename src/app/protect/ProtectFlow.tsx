"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { doneCount, jobsFor, parseProtect, type Email, type Job, type JobId, type JobState, type Phone, type ProtectAnswers, type ProtectProgress, type Yns } from "@/lib/protect/jobs";
import { saveProtectAction } from "./actions";
import { PasswordCheck } from "./PasswordCheck";
import { PushSetup } from "@/components/PushSetup";

const KEY = "holdline.protect";
const listeners = new Set<() => void>();
const readRaw = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
function store(p: ProtectProgress | null) {
  try {
    if (p) localStorage.setItem(KEY, JSON.stringify(p));
    else localStorage.removeItem(KEY);
  } catch {}
  for (const l of listeners) l();
}
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

type Account = { progress: ProtectProgress | null; shared: boolean; checkIn: boolean; hasPeople: boolean } | null;

/** "Protect me": three questions, then one job at a time. Progress on this phone, and on the account when signed in. */
export function ProtectFlow({ account, vapidKey }: { account: Account; vapidKey: string | null }) {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const local = useMemo(() => parseProtect(raw), [raw]);
  // The account's copy wins on first load, so another phone's progress shows here.
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current) return;
    seeded.current = true;
    if (account?.progress?.answers && !local?.answers) store(account.progress);
  }, [account, local]);

  const progress: ProtectProgress = local ?? { v: 1, jobs: {} };
  const [draft, setDraft] = useState<Partial<ProtectAnswers>>({});
  const [shared, setShared] = useState(account?.shared ?? false);
  const [checkIn, setCheckIn] = useState(account?.checkIn ?? false);
  const [msg, setMsg] = useState<string | null>(null);
  const [checkInMsg, setCheckInMsg] = useState<string | null>(null);
  const focusRef = useRef<HTMLHeadingElement>(null);
  const questionRef = useRef<HTMLHeadingElement>(null);
  const q = draft.screen === undefined ? "screen" : draft.phone === undefined ? "phone" : "email";
  // Each new question gets focus, so a screen reader or keyboard user isn't left on a button that disappeared.
  const lastQ = useRef(q);
  useEffect(() => {
    if (lastQ.current !== q) questionRef.current?.focus();
    lastQ.current = q;
  }, [q]);

  async function update(p: ProtectProgress, opts: { shared?: boolean; checkIn?: boolean } = {}) {
    store(p);
    if (!account) return;
    const r = await saveProtectAction({ progress: p, ...opts }).catch(() => ({ ok: false as const, error: "Saved on this phone. It couldn't reach your account just now." }));
    setMsg(r.ok ? null : r.error);
  }

  if (!progress.answers) {
    const choose = (patch: Partial<ProtectAnswers>) => {
      const d = { ...draft, ...patch };
      if (d.screen && d.phone && d.email) void update({ v: 1, answers: d as ProtectAnswers, jobs: progress.jobs });
      else setDraft(d);
    };
    const btn = (label: string, onClick: () => void) => (
      <button key={label} type="button" className="btn btn-quiet btn-big justify-start text-left" onClick={onClick}>
        {label}
      </button>
    );
    return (
      <section aria-labelledby="pq-h" className="grid gap-3">
        <p className="text-ink-soft">A check-up of your phone and accounts, one small job at a time. Question {q === "screen" ? 1 : q === "phone" ? 2 : 3} of 3</p>
        <h2 id="pq-h" ref={questionRef} tabIndex={-1} className="text-[1.6rem] font-bold leading-snug outline-none">
          {q === "screen" ? "Has anyone ever controlled your screen, or asked you to install an app so they could help?" : q === "phone" ? "What kind of phone do you have?" : "Which email do you use most?"}
        </h2>
        {q === "screen" && [btn("Yes", () => choose({ screen: "yes" })), btn("No", () => choose({ screen: "no" })), btn("I'm not sure", () => choose({ screen: "not_sure" as Yns }))]}
        {q === "phone" &&
          [btn("iPhone", () => choose({ phone: "iphone" })), btn("Android (for example Samsung, Google Pixel, Motorola)", () => choose({ phone: "android" })), btn("I'm not sure", () => choose({ phone: "not_sure" as Phone }))]}
        {q === "email" &&
          (
            [
              ["Gmail (Google)", "gmail"],
              ["Outlook or Hotmail (Microsoft)", "outlook"],
              ["iCloud (Apple)", "icloud"],
              ["Another one", "other"],
              ["I'm not sure", "not_sure"],
            ] as [string, Email][]
          ).map(([l, v]) => btn(l, () => choose({ email: v })))}
        {q !== "screen" && (
          <button type="button" className="btn btn-quiet justify-self-start" onClick={() => setDraft(q === "phone" ? {} : { screen: draft.screen })}>
            Back
          </button>
        )}
      </section>
    );
  }

  const jobs = jobsFor(progress.answers);
  const count = doneCount(jobs, progress);
  const now = jobs.find((j) => !progress.jobs[j.id]);
  const mark = (id: JobId, state: JobState | null) => {
    const next = { ...progress.jobs };
    if (state) next[id] = state;
    else delete next[id];
    void update({ ...progress, jobs: next });
    setTimeout(() => focusRef.current?.focus(), 0);
  };

  return (
    <div className="grid gap-6">
      <p className="text-[1.3rem] font-bold" role="status">
        {count.done} of {count.of} done
      </p>
      {now ? (
        <section aria-labelledby="job-now-h" className="card grid gap-3 border-2 border-ink p-5">
          <h2 id="job-now-h" ref={focusRef} tabIndex={-1} className="text-[1.6rem] font-bold leading-snug outline-none">
            {now.title}
          </h2>
          <JobBody j={now} />
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-primary btn-big" onClick={() => mark(now.id, "done")}>
              Done
            </button>
            <button type="button" className="btn btn-quiet btn-big" onClick={() => mark(now.id, "not_for_me")}>
              Not for me
            </button>
          </div>
          <AskForHelp title={now.title} />
        </section>
      ) : (
        <section className="card p-5">
          <h2 ref={focusRef} tabIndex={-1} className="text-[1.5rem] font-bold outline-none">
            You&apos;ve been through every job.
          </h2>
          <p>Well done for doing this. You can change anything below.</p>
        </section>
      )}

      <section aria-labelledby="jobs-h" className="grid gap-3">
        <h2 id="jobs-h" className="text-[1.3rem] font-bold">
          All the jobs
        </h2>
        <ol className="grid gap-3">
          {jobs.map((j) => {
            const st = progress.jobs[j.id];
            return (
              <li key={j.id} id={`job-${j.id}`} className="card scroll-mt-24 p-4">
                <details>
                  <summary className="cursor-pointer font-semibold">
                    {j.title}
                    <span className="ml-2 font-normal text-ink-soft">{st === "done" ? "— ✓ Done" : st === "not_for_me" ? "— Not for me" : ""}</span>
                  </summary>
                  <div className="mt-2 grid gap-3">
                    {j === now ? <p className="text-ink-soft">This is the job at the top of the page.</p> : <JobBody j={j} />}
                    <div className="flex flex-wrap gap-3">
                      {st !== "done" && (
                        <button type="button" className="btn btn-quiet" onClick={() => mark(j.id, "done")}>
                          Done
                        </button>
                      )}
                      {st && (
                        <button type="button" className="btn btn-quiet" onClick={() => mark(j.id, null)}>
                          Mark as not done
                        </button>
                      )}
                    </div>
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      </section>

      {account ? (
        <section aria-labelledby="share-h" className="card grid gap-3 p-5">
          <h2 id="share-h" className="text-[1.3rem] font-bold">
            Your choices
          </h2>
          {account.hasPeople && (
            <label className="choice">
              <input
                type="checkbox"
                className="h-6 w-6 shrink-0"
                checked={shared}
                onChange={(e) => {
                  setShared(e.target.checked);
                  void update(progress, { shared: e.target.checked });
                }}
              />
              Let my people see how many jobs I&apos;ve done (only the number, like &ldquo;3 of 8 done&rdquo;)
            </label>
          )}
          <label className="choice">
            <input
              type="checkbox"
              className="h-6 w-6 shrink-0"
              checked={checkIn}
              onChange={(e) => {
                const on = e.target.checked;
                setCheckIn(on);
                void update(progress, { checkIn: on });
                const when = new Date(Date.now() + 91 * 86_400_000).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
                setCheckInMsg(on ? `Done. We'll remind you around ${when}.` : "Done. No reminder.");
              }}
            />
            Remind me to do a check-up every 3 months
          </label>
          {checkInMsg && <p role="status">{checkInMsg}</p>}
          {checkIn && <PushSetup vapidKey={vapidKey} who="reminder" />}
        </section>
      ) : (
        <p className="text-ink-soft">Your progress is saved on this phone. Sign in to keep it on your account and get a reminder every 3 months.</p>
      )}
      {msg && <p role="status">{msg}</p>}
      <button
        type="button"
        className="btn btn-quiet justify-self-start"
        onClick={() => {
          setDraft({});
          void update({ v: 1, jobs: progress.jobs });
        }}
      >
        Change my answers
      </button>
    </div>
  );
}

function JobBody({ j }: { j: Job }) {
  return (
    <div className="grid gap-2">
      <p>{j.why}</p>
      <ol className="grid list-decimal gap-1 pl-6">
        {j.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {j.note && <p className="text-ink-soft">{j.note}</p>}
      {j.id === "change_password" && <PasswordCheck />}
      <p className="text-[0.85rem] text-ink-faint">
        Source{j.source.length > 1 ? "s" : ""}:{" "}
        {j.source.map((s, i) => (
          <span key={s.url}>
            {i > 0 && "; "}
            <a href={s.url} target="_blank" rel="noopener noreferrer">
              {s.title}
            </a>{" "}
            (checked {s.checkedOn})
          </span>
        ))}
      </p>
    </div>
  );
}

/** "Ask for help": a text or WhatsApp to someone they trust, with the job's name. */
function AskForHelp({ title }: { title: string }) {
  const body = encodeURIComponent(`Could you help me with something on my phone? It's this: ${title}.`);
  return (
    <div className="grid gap-2">
      <p className="font-semibold">Ask for help</p>
      <div className="flex flex-wrap gap-3">
        <a className="btn btn-quiet btn-big" href={`sms:?&body=${body}`}>
          Send a text
        </a>
        <a className="btn btn-quiet btn-big" href={`https://wa.me/?text=${body}`} target="_blank" rel="noopener noreferrer">
          Send on WhatsApp
        </a>
      </div>
    </div>
  );
}
