"use client";

import { useId, useMemo, useState } from "react";
import {
  buildPlan,
  METHOD_LABELS,
  PAYMENT_METHODS,
  REMOTE_OPTIONS,
  WHEN_OPTIONS,
  type EmergencyInput,
  type PaymentMethod,
  type Remote,
  type When,
} from "@/lib/emergency/plan";
import type { CountryCode } from "@/lib/emergency/packs";
import { CopyButton } from "@/components/CopyButton";

const WHEN_LABELS: Record<When, string> = {
  about_to_pay: "It hasn't happened yet, they're about to pay",
  last_24_hours: "In the last 24 hours",
  last_week: "In the last week",
  longer_ago: "Longer ago",
};
const REMOTE_LABELS: Record<Remote, string> = {
  yes: "Yes",
  no: "No",
  not_sure: "Not sure",
};

type Partial = { country?: CountryCode; method?: PaymentMethod; when?: When; remoteAccess?: Remote; caller?: "self" | "relative" };

export function EmergencyFlow({
  countries,
  initial = {},
}: {
  countries: { code: CountryCode; name: string; emergencyPhone?: string; emergencyNote?: string }[];
  initial?: Partial;
}) {
  const [a, setA] = useState<Partial>({ caller: "self", ...initial });
  const complete = a.country && a.method && a.when && a.remoteAccess;
  const plan = useMemo(() => (complete ? buildPlan(a as EmergencyInput) : null), [a, complete]);
  const chosen = countries.find((c) => c.code === a.country);
  const countryName = chosen?.name;
  // Shown as soon as a country is picked: nobody should have to answer payment questions first.
  const emergency = chosen ? { phone: chosen.emergencyPhone, note: chosen.emergencyNote } : null;

  return (
    <div className="mt-6 grid gap-6">
      <div className="card border-danger bg-danger-bg p-4">
        <p className="font-semibold text-danger">
          If anyone is in danger, or someone is on their way to collect money, call your local emergency number now.
        </p>
        {emergency?.phone ? (
          <p className="mt-1 text-danger">
            In {countryName}:{" "}
            <a className="btn mt-2 border-danger bg-white font-bold text-danger" href={`tel:${emergency.phone}`}>
              Call {emergency.phone}
            </a>
          </p>
        ) : emergency?.note ? (
          <p className="mt-1 text-danger">{emergency.note}</p>
        ) : null}
      </div>

      <form className="grid gap-6" onSubmit={(e) => e.preventDefault()} aria-label="About the payment">
        <Question
          legend="1. Which country is the person in?"
          name="country"
          value={a.country}
          options={[...countries.map((c) => ({ value: c.code, label: c.name })), { value: "OTHER" as CountryCode, label: "Somewhere else" }]}
          onChange={(v) => setA({ ...a, country: v })}
        />
        <Question
          legend="2. How was the money sent (or about to be sent)?"
          name="method"
          value={a.method}
          options={PAYMENT_METHODS.map((m) => ({ value: m, label: METHOD_LABELS[m] }))}
          onChange={(v) => setA({ ...a, method: v })}
        />
        <Question
          legend="3. When?"
          name="when"
          value={a.when}
          options={WHEN_OPTIONS.map((w) => ({ value: w, label: WHEN_LABELS[w] }))}
          onChange={(v) => setA({ ...a, when: v })}
        />
        <Question
          legend="4. Has anyone been given remote access to their computer or phone?"
          hint="For example, they installed an app so a 'support person' could see or control the screen."
          name="remote"
          value={a.remoteAccess}
          options={REMOTE_OPTIONS.map((r) => ({ value: r, label: REMOTE_LABELS[r] }))}
          onChange={(v) => setA({ ...a, remoteAccess: v })}
        />
      </form>

      <section aria-live="polite" aria-label="What to do now">
        {!plan ? (
          <p className="card p-4 text-ink-soft">Answer the four questions and the steps will appear here.</p>
        ) : (
          <div className="grid gap-4">
            <h2 className="text-[1.5rem] font-bold">What to do now, in order</h2>
            <p className="font-semibold text-accent">{plan.urgencyNote}</p>
            <ol className="grid gap-4">
              {plan.steps.map((s, i) => (
                <li key={s.id} className="card p-4 sm:p-5">
                  <h3 className="flex items-baseline gap-3 text-[1.2rem] font-bold">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-[1rem] text-white" aria-hidden="true">
                      {i + 1}
                    </span>
                    <span><span className="sr-only">Step {i + 1}: </span>{s.title}</span>
                  </h3>
                  <ul className="mt-2 grid list-disc gap-1 pl-6">
                    {s.detail.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                  {s.contacts.length > 0 && (
                    <ul className="mt-3 grid gap-2">
                      {s.contacts.map((c) => (
                        <li key={c.id} className="rounded-lg bg-sunk p-3">
                          <div className="font-semibold">{c.label}</div>
                          {c.phone && (
                            <a
                              href={`tel:${c.phone.replace(/\s/g, "")}`}
                              className="btn btn-primary mt-2 w-full text-[1.15rem] sm:w-auto"
                              aria-label={`Call ${c.phone}: ${c.label}`}
                            >
                              Call {c.phone}
                            </a>
                          )}
                          {c.url && !c.url.startsWith("mailto:") && (
                            <div className="mt-1">
                              <a href={c.url} rel="noopener noreferrer" target="_blank" className="inline-flex min-h-12 items-center">{c.url.replace(/^https:\/\//, "").replace(/\/$/, "")}</a>
                            </div>
                          )}
                          {c.note && <p className="mt-1 text-[0.95rem] text-ink-soft">{c.note}</p>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {s.id === "contact_provider" && (
                    <div className="mt-4 rounded-lg border-2 border-dashed border-line p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-bold">What to say on the call</h4>
                        <CopyButton text={plan.bankScript} label="Copy the script" />
                      </div>
                      <fieldset className="mt-2">
                        <legend className="text-[0.95rem] font-semibold">Who is calling the bank?</legend>
                        <div className="mt-1 flex flex-wrap gap-2">
                          {(["self", "relative"] as const).map((v) => (
                            <label key={v} className="choice">
                              <input type="radio" name="caller" className="h-5 w-5 shrink-0" checked={a.caller === v} onChange={() => setA({ ...a, caller: v })} />
                              {v === "self" ? "The account holder" : "Me, with them on the call"}
                            </label>
                          ))}
                        </div>
                        {a.caller === "relative" && (
                          <p className="mt-2 text-[0.95rem] text-ink-soft">Banks usually need to speak to the account holder, so try to have them with you on speaker.</p>
                        )}
                      </fieldset>
                      <p className="mt-2 whitespace-pre-line">{plan.bankScript}</p>
                    </div>
                  )}
                  {s.sources.length > 0 && (
                    <p className="mt-3 text-[0.85rem] text-ink-faint">
                      Source{s.sources.length > 1 ? "s" : ""}:{" "}
                      {dedupe(s.sources).map((src, j) => (
                        <span key={src.url}>
                          {j > 0 && "; "}
                          <a href={src.url} rel="noopener noreferrer" target="_blank">{src.title}</a> (checked {src.checkedOn})
                        </span>
                      ))}
                    </p>
                  )}
                </li>
              ))}
            </ol>
            <p className="text-[0.9rem] text-ink-soft">
              This is general guidance, not legal or financial advice. Your bank and the police can tell you what applies to you.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function dedupe<T extends { url: string }>(xs: T[]) {
  return [...new Map(xs.map((x) => [x.url, x])).values()];
}

function Question<T extends string>({
  legend,
  hint,
  name,
  value,
  options,
  onChange,
}: {
  legend: string;
  hint?: string;
  name: string;
  value?: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const hintId = useId();
  return (
    <fieldset aria-describedby={hint ? hintId : undefined}>
      <legend className="text-[1.15rem] font-bold">{legend}</legend>
      {hint && <p id={hintId} className="text-ink-soft">{hint}</p>}
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.value} className="choice">
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="h-5 w-5 shrink-0 accent-[var(--ink)]"
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
