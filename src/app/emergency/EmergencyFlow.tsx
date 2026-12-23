"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { buildHelp, HAPPENED, HAPPENED_LABELS, METHOD_LABELS, parseProgress, PAYMENT_METHODS, stepsTaken, type Happened, type HelpStep, type PaymentMethod, type Progress, type StepState } from "@/lib/emergency/happened";
import type { CountryCode } from "@/lib/emergency/packs";
import { setCountry, useCountry } from "@/lib/country";
import { CopyButton } from "@/components/CopyButton";

/** Progress is kept on this device only, never sent anywhere. */
const KEY = "holdline.help";
const listeners = new Set<() => void>();
const readRaw = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
function save(p: Progress | null) {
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

type Country = { code: CountryCode; name: string; emergencyPhone?: string; emergencyNote?: string };
type Screen = "what" | "method" | "country" | "steps";

const TELL_TEXT = "Something has happened with a scam. Can you call me, please?";

export function EmergencyFlow({ countries, initial = {} }: { countries: Country[]; initial?: { country?: CountryCode; method?: PaymentMethod; paid?: boolean; caller?: "self" | "relative" } }) {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const saved = useMemo(() => parseProgress(raw), [raw]);
  const remembered = useCountry();
  const country = initial.country ?? saved?.country ?? remembered ?? undefined;
  const [picked, setPicked] = useState<Set<Happened>>(new Set(initial.paid ? ["paid"] : []));
  const [method, setMethod] = useState<PaymentMethod | undefined>(initial.method);
  const [screen, setScreen] = useState<Screen>("what");
  const [caller, setCaller] = useState<"self" | "relative">(initial.caller ?? "self");
  const [showRecord, setShowRecord] = useState(false);
  // A list saved on this phone from before: ask whether it's the same thing or something new.
  const [resumeAnswered, setResumeAnswered] = useState(false);
  const focusRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // A saved plan on this device opens at the step they were on.
  const progress: Progress | null = saved && saved.happened.length ? saved : null;
  const current: Screen = progress ? "steps" : screen;

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    focusRef.current?.focus();
  }, [current, progress?.steps]);

  const chosen = countries.find((c) => c.code === (progress?.country ?? country));

  function start(c: CountryCode | undefined) {
    const p: Progress = { v: 1, country: c, happened: [...picked], method: picked.has("paid") ? (method ?? "not_sure") : undefined, startedAt: new Date().toISOString(), steps: {} };
    setResumeAnswered(true);
    save(p);
  }
  function next(from: Screen) {
    if (from === "what") return picked.has("paid") ? setScreen("method") : country ? start(country) : setScreen("country");
    if (from === "method") return country ? start(country) : setScreen("country");
  }

  return (
    <div className="mt-4 grid gap-6">
      <div className="card border-danger bg-danger-bg p-4">
        <p className="font-semibold text-danger">If anyone is in danger, or someone is on their way to collect money, call your local emergency number now.</p>
        {chosen?.emergencyPhone ? (
          <a className="btn mt-2 border-danger bg-white font-bold text-danger" href={`tel:${chosen.emergencyPhone}`}>
            Call {chosen.emergencyPhone}
          </a>
        ) : chosen?.emergencyNote ? (
          <p className="mt-1 text-danger">{chosen.emergencyNote}</p>
        ) : null}
      </div>

      {current === "what" && (
        <fieldset className="grid min-w-0 gap-3">
          <legend className="mb-2">
            <h2 ref={focusRef} tabIndex={-1} className="text-[1.6rem] font-bold leading-snug outline-none">
              What happened? Choose all that apply.
            </h2>
          </legend>
          {HAPPENED.map((k) => (
            <label key={k} className="choice">
              <input
                type="checkbox"
                className="h-6 w-6 shrink-0"
                checked={picked.has(k)}
                onChange={(e) => {
                  const s = new Set(picked);
                  if (e.target.checked) s.add(k);
                  else s.delete(k);
                  setPicked(s);
                }}
              />
              {HAPPENED_LABELS[k]}
            </label>
          ))}
          <button type="button" className="btn btn-primary btn-big justify-self-start" disabled={!picked.size} onClick={() => next("what")}>
            Show me what to do
          </button>
        </fieldset>
      )}

      {current === "method" && (
        <fieldset className="grid min-w-0 gap-3">
          <legend className="mb-2">
            <h2 ref={focusRef} tabIndex={-1} className="text-[1.6rem] font-bold leading-snug outline-none">
              How was the money sent?
            </h2>
          </legend>
          {PAYMENT_METHODS.map((m) => (
            <button
              key={m}
              type="button"
              className="btn btn-quiet btn-big justify-start text-left"
              onClick={() => {
                setMethod(m);
                if (country) save({ v: 1, country, happened: [...picked], method: m, steps: {} });
                else setScreen("country");
              }}
            >
              {m === "not_sure" ? "I'm not sure" : METHOD_LABELS[m]}
            </button>
          ))}
          <button type="button" className="btn btn-quiet justify-self-start" onClick={() => setScreen("what")}>
            Back
          </button>
        </fieldset>
      )}

      {current === "country" && (
        <fieldset className="grid min-w-0 gap-3">
          <legend className="mb-2">
            <h2 ref={focusRef} tabIndex={-1} className="text-[1.6rem] font-bold leading-snug outline-none">
              Which country are you in?
            </h2>
          </legend>
          {[...countries.map((c) => ({ code: c.code, name: c.name })), { code: "OTHER" as CountryCode, name: "Somewhere else" }].map((c) => (
            <button
              key={c.code}
              type="button"
              className="btn btn-quiet btn-big justify-start text-left"
              onClick={() => {
                setCountry(c.code);
                start(c.code);
              }}
            >
              {c.name}
            </button>
          ))}
          <button type="button" className="btn btn-quiet justify-self-start" onClick={() => setScreen(picked.has("paid") ? "method" : "what")}>
            Back
          </button>
        </fieldset>
      )}

      {current === "steps" && progress && !resumeAnswered && (
        <section aria-labelledby="resume-h" className="card grid gap-3 border-2 border-ink p-5">
          <h2 id="resume-h" className="text-[1.6rem] font-bold leading-snug">
            {progress.startedAt
              ? `Your list from ${new Date(progress.startedAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}`
              : "You have a list saved on this phone"}
          </h2>
          <p>Is this about the same thing, or has something new happened?</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-primary btn-big" onClick={() => setResumeAnswered(true)}>
              Carry on with this
            </button>
            <button
              type="button"
              className="btn btn-quiet btn-big"
              onClick={() => {
                save(null);
                setPicked(new Set(initial.paid ? ["paid"] : []));
                setScreen("what");
                setResumeAnswered(true);
              }}
            >
              Something new has happened
            </button>
          </div>
        </section>
      )}

      {current === "steps" && progress && resumeAnswered && (
        <Steps
          showCaller={initial.caller === "relative"}
          progress={progress}
          caller={caller}
          setCaller={setCaller}
          focusRef={focusRef}
          showRecord={showRecord}
          setShowRecord={setShowRecord}
          restart={() => {
            save(null);
            setPicked(new Set());
            setMethod(undefined);
            setScreen("what");
            setShowRecord(false);
          }}
        />
      )}
    </div>
  );
}

function Steps({
  showCaller,
  progress,
  caller,
  setCaller,
  focusRef,
  showRecord,
  setShowRecord,
  restart,
}: {
  showCaller: boolean;
  progress: Progress;
  caller: "self" | "relative";
  setCaller: (c: "self" | "relative") => void;
  focusRef: React.RefObject<HTMLHeadingElement | null>;
  showRecord: boolean;
  setShowRecord: (b: boolean) => void;
  restart: () => void;
}) {
  const steps = useMemo(() => buildHelp({ country: progress.country ?? "OTHER", happened: progress.happened, method: progress.method, caller }), [progress, caller]);
  const [cant, setCant] = useState<string | null>(null);
  const now = steps.find((s) => !progress.steps[s.id]);
  const done = steps.filter((s) => progress.steps[s.id]).length;

  const mark = (s: HelpStep, state: StepState) => {
    setCant(null);
    save({ ...progress, steps: { ...progress.steps, [s.id]: { state, at: new Date().toISOString() } } });
  };

  return (
    <div className="grid gap-6">
      <p className="text-ink-soft" role="status">
        {done} of {steps.length} steps done. This is saved on this phone only.
      </p>

      {now ? (
        <section aria-labelledby="now-h" className="card grid gap-3 border-2 border-ink p-5">
          <p className="text-ink-soft">Step {steps.indexOf(now) + 1} of {steps.length}</p>
          <h2 id="now-h" ref={focusRef} tabIndex={-1} className="text-[1.6rem] font-bold leading-snug outline-none">
            {now.title}
          </h2>
          <StepBody s={now} caller={caller} setCaller={setCaller} showCaller={showCaller} />
          {cant === now.id ? (
            <div className="grid gap-3 rounded-lg bg-sunk p-4" role="status">
              <h3 className="font-bold">Another way</h3>
              <ul className="grid list-disc gap-1 pl-6">
                {now.otherWay.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
              <TellMyPerson />
              <button type="button" className="btn btn-quiet btn-big justify-self-start" onClick={() => mark(now, "cant")}>
                Skip this step for now
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn btn-primary btn-big" onClick={() => mark(now, "done")}>
                Done
              </button>
              <button type="button" className="btn btn-quiet btn-big" onClick={() => setCant(now.id)}>
                I can&apos;t do this
              </button>
            </div>
          )}
        </section>
      ) : (
        <section aria-labelledby="now-h" className="card grid gap-3 p-5">
          <h2 id="now-h" ref={focusRef} tabIndex={-1} className="text-[1.6rem] font-bold leading-snug outline-none">
            You&apos;ve been through every step.
          </h2>
          <p>Anything you skipped is marked below. You can come back to it at any time on this phone.</p>
        </section>
      )}

      {cant !== now?.id && <TellMyPerson />}

      <section aria-labelledby="all-h" className="grid gap-3">
        <h2 id="all-h" className="text-[1.3rem] font-bold">
          The whole list
        </h2>
        <ol className="grid gap-3">
          {steps.map((s, i) => {
            const st = progress.steps[s.id];
            return (
              <li key={s.id} className="card p-4">
                <details open={s === now}>
                  <summary className="cursor-pointer font-semibold">
                    {i + 1}. {s.title}
                    <span className="ml-2 font-normal text-ink-soft">{st?.state === "done" ? "— ✓ Done" : st?.state === "cant" ? "— Skipped for now" : s === now ? "— Now" : ""}</span>
                  </summary>
                  <div className="mt-2 grid gap-2">
                    <StepBody s={s} caller={caller} setCaller={setCaller} showCaller={showCaller} />
                    {st && (
                      <button
                        type="button"
                        className="btn btn-quiet justify-self-start"
                        onClick={() => {
                          const copy = { ...progress.steps };
                          delete copy[s.id];
                          save({ ...progress, steps: copy });
                        }}
                      >
                        Mark as not done
                      </button>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="rec-h" className="card grid gap-3 p-5">
        <h2 id="rec-h" className="text-[1.3rem] font-bold">
          A record for your bank and the police
        </h2>
        <p className="text-ink-soft">It lists what happened and the steps you&apos;ve taken, with times. It&apos;s made on this phone; nothing is sent.</p>
        <button type="button" className="btn btn-quiet btn-big justify-self-start" onClick={() => setShowRecord(!showRecord)} aria-expanded={showRecord}>
          {showRecord ? "Hide my record" : "Show my record"}
        </button>
        {showRecord && <Record progress={progress} steps={steps} />}
      </section>

      <button type="button" className="btn btn-quiet justify-self-start" onClick={restart}>
        Start again (clears this phone&apos;s list)
      </button>
      <p className="text-[0.9rem] text-ink-soft">This is general guidance, not legal or financial advice. Your bank and the police can tell you what applies to you.</p>
    </div>
  );
}

function StepBody({ s, caller, setCaller, showCaller }: { s: HelpStep; caller: "self" | "relative"; setCaller: (c: "self" | "relative") => void; showCaller: boolean }) {
  return (
    <div className="grid gap-3">
      <ul className="grid list-disc gap-1 pl-6">
        {s.detail.map((d) => (
          <li key={d}>{d}</li>
        ))}
      </ul>
      {s.contacts.length > 0 && (
        <ul className="grid gap-2">
          {s.contacts.map((c) => (
            <li key={c.id} className="rounded-lg bg-sunk p-3">
              <div className="font-semibold">{c.label}</div>
              {c.phone && (
                <a href={`tel:${c.phone.replace(/\s/g, "")}`} className="btn btn-primary mt-2 w-full text-[1.15rem] sm:w-auto" aria-label={`Call ${c.phone}: ${c.label}`}>
                  Call {c.phone}
                </a>
              )}
              {c.url && !c.url.startsWith("mailto:") && (
                <div className="mt-1">
                  <a href={c.url} rel="noopener noreferrer" target="_blank" className="inline-flex min-h-12 items-center break-all">
                    {c.url.replace(/^https:\/\//, "").replace(/\/$/, "")}
                  </a>
                </div>
              )}
              {c.note && <p className="mt-1 text-[0.95rem] text-ink-soft">{c.note}</p>}
            </li>
          ))}
        </ul>
      )}
      {s.script && (
        <div className="rounded-lg border-2 border-dashed border-line p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">What to say on the call</h3>
            <CopyButton text={s.script} label="Copy the script" />
          </div>
          {showCaller && (
          <fieldset className="mt-2">
            <legend className="text-[0.95rem] font-semibold">Who is calling the bank?</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {(["self", "relative"] as const).map((v) => (
                <label key={v} className="choice">
                  <input type="radio" name={`caller-${s.id}`} className="h-5 w-5 shrink-0" checked={caller === v} onChange={() => setCaller(v)} />
                  {v === "self" ? "They are: it's their account" : "I am, with them on the call"}
                </label>
              ))}
            </div>
          </fieldset>
          )}
          <p className="mt-2 whitespace-pre-line">{s.script}</p>
        </div>
      )}
      {s.sources.length > 0 && (
        <p className="text-[0.85rem] text-ink-faint">
          Source{s.sources.length > 1 ? "s" : ""}:{" "}
          {[...new Map(s.sources.map((x) => [x.url, x])).values()].map((src, j) => (
            <span key={src.url}>
              {j > 0 && "; "}
              <a href={src.url} rel="noopener noreferrer" target="_blank">
                {src.title}
              </a>{" "}
              (checked {src.checkedOn})
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

/** One tap to a person they trust, by text or WhatsApp. Works without an account, and offline it still opens the messages app. */
function TellMyPerson() {
  const body = encodeURIComponent(TELL_TEXT);
  return (
    <div className="grid gap-2">
      <p className="font-semibold">Tell someone you trust</p>
      <div className="flex flex-wrap gap-3">
        <a className="btn btn-quiet btn-big" href={`sms:?&body=${body}`}>
          Send a text
        </a>
        <a className="btn btn-quiet btn-big" href={`https://wa.me/?text=${body}`} rel="noopener noreferrer" target="_blank">
          Send on WhatsApp
        </a>
      </div>
      <p className="text-[0.95rem] text-ink-soft">It says: &ldquo;{TELL_TEXT}&rdquo; You choose who it goes to.</p>
    </div>
  );
}

function Record({ progress, steps }: { progress: Progress; steps: HelpStep[] }) {
  const taken = stepsTaken(steps, progress);
  const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  return (
    <div className="grid gap-3 rounded-lg border-2 border-line p-4">
      <h3 className="font-bold">What happened</h3>
      <ul className="grid list-disc gap-1 pl-6">
        {progress.happened.map((h) => (
          <li key={h}>{HAPPENED_LABELS[h]}</li>
        ))}
        {progress.method && <li>Paid by: {METHOD_LABELS[progress.method]}</li>}
      </ul>
      <h3 className="font-bold">Steps taken</h3>
      {taken.length ? (
        <ul className="grid list-disc gap-1 pl-6">
          {taken.map((t) => (
            <li key={t.title}>
              {when(t.at)}: {t.title} — {t.state === "done" ? "done" : "couldn't do yet"}
            </li>
          ))}
        </ul>
      ) : (
        <p>None marked yet.</p>
      )}
      <p className="text-ink-soft">Add the amounts, dates and names yourself when you talk to the bank. HoldLine doesn&apos;t keep them.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-quiet" onClick={() => window.print()}>
          Print
        </button>
        <CopyButton
          text={[
            "What happened:",
            ...progress.happened.map((h) => `- ${HAPPENED_LABELS[h]}`),
            ...(progress.method ? [`- Paid by: ${METHOD_LABELS[progress.method]}`] : []),
            "",
            "Steps taken:",
            ...taken.map((t) => `- ${when(t.at)}: ${t.title} (${t.state === "done" ? "done" : "couldn't do yet"})`),
          ].join("\n")}
          label="Copy my record"
        />
      </div>
    </div>
  );
}
