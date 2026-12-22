"use client";

import { useId, useState } from "react";
import type { Draft, DraftClaim, SourceKey } from "@/lib/cases/draft";
import { quoteExists } from "@/lib/text/quote";
import { ORG_TYPES, PAYMENT_METHODS, REQUESTED_ACTIONS } from "@/lib/checks/process-rules";
import { ACTION_LABEL, METHOD_LABEL, ORG_TYPE_LABEL, PERSON_ROLE_LABEL, SOURCE_LABEL } from "@/lib/labels";

const PERSON_ROLES = Object.keys(PERSON_ROLE_LABEL) as (keyof typeof PERSON_ROLE_LABEL)[];

function blankClaim(source: SourceKey): DraftClaim {
  return {
    quote: "",
    source,
    summary: "",
    saidBy: "",
    speakerOrgType: "unknown",
    speakerOrgName: null,
    requestedAction: "none",
    paymentMethod: "unknown",
    namedPerson: null,
    suggestedRuleId: "none",
  };
}

export function DraftEditor({
  initial,
  usedAi,
  aiMessage,
  dropped,
  saving,
  error,
  onBack,
  onSave,
}: {
  initial: Draft;
  usedAi: boolean;
  aiMessage?: string;
  dropped: { claims: number; paymentQuotes: number };
  saving: boolean;
  error: string | null;
  onBack: () => void;
  onSave: (d: Draft) => void;
}) {
  const [d, setD] = useState<Draft>(initial);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const sourceText = (k: SourceKey) => d.sources.find((s) => s.key === k)?.text ?? "";
  const badQuotes = d.claims.filter((c) => c.quote.trim() && !quoteExists(c.quote, sourceText(c.source))).length;
  const [hint, setHint] = useState<string | null>(null);

  return (
    <div className="grid gap-8">
      <div>
        <p className="eyebrow">Step 2 of 2 · Check before saving</p>
        <h1 className="mt-1 text-[1.9rem] font-bold leading-tight">Is this right?</h1>
        <p className="mt-2 text-ink-soft">
          {usedAi
            ? "This is the AI's first reading. It's a draft: change anything, remove anything, add what's missing. Nothing is saved until you press Save."
            : "Add the claims, payments and people yourself. Nothing is saved until you press Save."}
        </p>
        {aiMessage && (
          <p className="card mt-3 border-line bg-sunk p-4" role="status">
            {aiMessage}
          </p>
        )}
        {(dropped.claims > 0 || dropped.paymentQuotes > 0) && (
          <p className="mt-3 text-[0.95rem] text-ink-soft" role="status">
            We removed {dropped.claims > 0 && `${dropped.claims} claim${dropped.claims > 1 ? "s" : ""}`}
            {dropped.claims > 0 && dropped.paymentQuotes > 0 && " and "}
            {dropped.paymentQuotes > 0 && `${dropped.paymentQuotes} payment quote${dropped.paymentQuotes > 1 ? "s" : ""}`} because the
            exact words couldn&apos;t be found in what you gave us.
          </p>
        )}
      </div>

      {d.warnings.length > 0 && (
        <section className="card border-2 border-differ bg-differ-bg p-4" aria-labelledby="warn-h">
          <h2 id="warn-h" className="flex items-center gap-2 font-bold text-differ">
            <BreakGlyph /> Something in these messages is written for a computer, not a person
          </h2>
          <ul className="mt-2 grid list-disc gap-1 pl-6">
            {d.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
          <p className="mt-2 text-[0.95rem]">We didn&apos;t follow it. It&apos;s worth knowing about: real banks and families don&apos;t write to AI tools.</p>
        </section>
      )}

      <Section title="What you gave us" hint={"You can correct the text. Tip: select some words in it, then press \u201cMake these words a claim\u201d."}>
        {d.sources.map((s, i) => (
          <div key={s.key} className="grid gap-2">
            <div className="grid gap-2 sm:grid-cols-[1fr_1fr]">
              <TextField label={`${SOURCE_LABEL[s.key]}: given by`} value={s.givenBy} max={80} onChange={(v) => set("sources", d.sources.map((x, j) => (j === i ? { ...x, givenBy: v } : x)))} />
              <TextField label="When (optional)" value={s.occurredOn ?? ""} max={60} placeholder="e.g. Monday 2 Dec" onChange={(v) => set("sources", d.sources.map((x, j) => (j === i ? { ...x, occurredOn: v || null } : x)))} />
            </div>
            <label className="grid gap-1">
              <span className="sr-only">{SOURCE_LABEL[s.key]} text</span>
              <textarea
                id={`src-${s.key}`}
                className="field min-h-28"
                rows={5}
                maxLength={20000}
                value={s.text}
                onChange={(e) => set("sources", d.sources.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
              />
            </label>
            <button
              type="button"
              className="btn btn-quiet justify-self-start"
              onClick={() => {
                const ta = document.getElementById(`src-${s.key}`) as HTMLTextAreaElement | null;
                const picked = ta ? ta.value.slice(ta.selectionStart, ta.selectionEnd).trim() : "";
                if (picked.length < 3) {
                  setHint(`Select a few words in \u201c${SOURCE_LABEL[s.key]}\u201d first.`);
                  return;
                }
                setHint(null);
                set("claims", [...d.claims, { ...blankClaim(s.key), quote: picked.slice(0, 500) }]);
              }}
            >
              Make these words a claim
            </button>
          </div>
        ))}
      </Section>

      {hint && (
        <p role="status" className="font-semibold text-differ">
          {hint}
        </p>
      )}
      <Section
        title={`Claims (${d.claims.length})`}
        hint="Things someone said that matter or could be checked. Each needs the exact words."
      >
        {d.claims.length === 0 && <p className="text-ink-soft">No claims yet.</p>}
        {d.claims.map((c, i) => (
          <ClaimEditor
            key={i}
            c={c}
            n={i + 1}
            sources={d.sources.map((s) => s.key)}
            found={quoteExists(c.quote, sourceText(c.source))}
            onChange={(nc) => set("claims", d.claims.map((x, j) => (j === i ? nc : x)))}
            onRemove={() => set("claims", d.claims.filter((_, j) => j !== i))}
          />
        ))}
        {d.claims.length < 30 && d.sources.length > 0 && (
          <button
            type="button"
            className="btn btn-quiet justify-self-start"
            onClick={() => set("claims", [...d.claims, blankClaim(d.sources[d.sources.length - 1].key)])}
          >
            Add a claim
          </button>
        )}
      </Section>

      <Section title={`Payments (${d.payments.length})`} hint="Made or planned. Leave blank what you don't know.">
        {d.payments.map((p, i) => {
          const up = (patch: Partial<typeof p>) => set("payments", d.payments.map((x, j) => (j === i ? { ...x, ...patch } : x)));
          return (
            <fieldset key={i} className="card grid gap-3 p-4 sm:grid-cols-3">
              <legend className="sr-only">Payment {i + 1}</legend>
              <SelectField label="Made or planned" value={p.status} options={[["made", "Already made"], ["planned", "Planned"]]} onChange={(v) => up({ status: v as "made" | "planned" })} />
              <TextField label="Amount" value={p.amount ?? ""} max={30} inputMode="decimal" onChange={(v) => up({ amount: v || null })} />
              <TextField label="Currency" value={p.currency ?? ""} max={10} placeholder="e.g. GBP" onChange={(v) => up({ currency: v || null })} />
              <TextField label="Paid to" value={p.payee ?? ""} max={120} onChange={(v) => up({ payee: v || null })} />
              <SelectField label="How" value={p.method} options={PAYMENT_METHODS.map((m) => [m, METHOD_LABEL[m]])} onChange={(v) => up({ method: v as typeof p.method })} />
              <TextField label="When" value={p.date ?? ""} max={60} onChange={(v) => up({ date: v || null })} />
              <div className="sm:col-span-3">
                <button type="button" className="btn btn-quiet" onClick={() => set("payments", d.payments.filter((_, j) => j !== i))}>
                  Remove this payment
                </button>
              </div>
            </fieldset>
          );
        })}
        {d.payments.length < 20 && (
          <button
            type="button"
            className="btn btn-quiet justify-self-start"
            onClick={() => set("payments", [...d.payments, { status: "made", amount: null, currency: null, payee: null, method: "unknown", date: null, reason: null, quote: null, source: null }])}
          >
            Add a payment
          </button>
        )}
      </Section>

      <Section title={`People and organisations`} hint="Who is involved, and who they say they are.">
        {d.people.map((p, i) => (
          <div key={`p${i}`} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <TextField label="Name" value={p.name} max={80} onChange={(v) => set("people", d.people.map((x, j) => (j === i ? { ...x, name: v } : x)))} />
            <SelectField label="Role" value={p.role} options={PERSON_ROLES.map((r) => [r, PERSON_ROLE_LABEL[r]])} onChange={(v) => set("people", d.people.map((x, j) => (j === i ? { ...x, role: v as typeof p.role } : x)))} />
            {p.role !== "person_at_risk" ? (
              <button type="button" className="btn btn-quiet" onClick={() => set("people", d.people.filter((_, j) => j !== i))} aria-label={`Remove ${p.name || "person"}`}>
                Remove
              </button>
            ) : (
              <span />
            )}
          </div>
        ))}
        {d.organisations.map((o, i) => (
          <div key={`o${i}`} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <TextField label="Organisation (as they named it)" value={o.name} max={100} onChange={(v) => set("organisations", d.organisations.map((x, j) => (j === i ? { ...x, name: v } : x)))} />
            <SelectField label="Type" value={o.orgType} options={ORG_TYPES.map((t) => [t, ORG_TYPE_LABEL[t]])} onChange={(v) => set("organisations", d.organisations.map((x, j) => (j === i ? { ...x, orgType: v as typeof o.orgType } : x)))} />
            <button type="button" className="btn btn-quiet" onClick={() => set("organisations", d.organisations.filter((_, j) => j !== i))} aria-label={`Remove ${o.name || "organisation"}`}>
              Remove
            </button>
          </div>
        ))}
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-quiet" onClick={() => set("people", [...d.people, { name: "", role: "named_person", description: null }])}>
            Add a person
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => set("organisations", [...d.organisations, { name: "", orgType: "unknown" }])}>
            Add an organisation
          </button>
        </div>
      </Section>

      <Section title="What we don't know yet" hint="Up to three important questions.">
        {[0, 1, 2].map((i) => (
          <TextField
            key={i}
            label={`Question ${i + 1}`}
            value={d.gaps[i] ?? ""}
            max={200}
            onChange={(v) => {
              const g = [...d.gaps];
              g[i] = v;
              set("gaps", g.filter((x, j) => x || j < i).slice(0, 3));
            }}
          />
        ))}
      </Section>

      {error && (
        <p role="alert" className="card border-danger bg-danger-bg p-4 text-danger">
          {error}
        </p>
      )}
      {badQuotes > 0 && (
        <p role="status" className="font-semibold text-differ">
          {badQuotes} claim{badQuotes > 1 ? "s have" : " has"} words we can&apos;t find in the text above. {badQuotes > 1 ? "They" : "It"} won&apos;t be saved unless you fix the quote.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-accent" disabled={saving} onClick={() => onSave({ ...d, people: d.people.filter((p) => p.name.trim()), organisations: d.organisations.filter((o) => o.name.trim()), claims: d.claims.filter((c) => c.quote.trim().length >= 3).map((c) => ({ ...c, summary: c.summary.trim() || c.quote.slice(0, 240), saidBy: c.saidBy.trim() || "Not sure" })) })}>
          {saving ? "Saving and checking…" : "Save the case"}
        </button>
        <button type="button" className="btn btn-quiet" disabled={saving} onClick={onBack}>
          Back
        </button>
      </div>
    </div>
  );
}

function ClaimEditor({
  c,
  n,
  sources,
  found,
  onChange,
  onRemove,
}: {
  c: DraftClaim;
  n: number;
  sources: SourceKey[];
  found: boolean;
  onChange: (c: DraftClaim) => void;
  onRemove: () => void;
}) {
  const up = (patch: Partial<DraftClaim>) => onChange({ ...c, ...patch });
  const qid = useId();
  return (
    <fieldset className="card grid gap-3 p-4">
      <legend className="sr-only">Claim {n}</legend>
      <label className="grid gap-1" htmlFor={qid}>
        <span className="font-semibold">Exact words</span>
      </label>
      <textarea
        id={qid}
        className="field min-h-20"
        rows={2}
        maxLength={500}
        value={c.quote}
        onChange={(e) => up({ quote: e.target.value })}
        aria-describedby={`${qid}-st`}
      />
      <p id={`${qid}-st`} className={found || !c.quote.trim() ? "text-[0.9rem] text-ok" : "text-[0.9rem] font-semibold text-differ"} aria-live="polite">
        {!c.quote.trim() ? "" : found ? "✓ Found in the text" : "✗ Not found in the text yet. Copy the words exactly."}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField label="Where it's from" value={c.source} options={sources.map((s) => [s, SOURCE_LABEL[s]])} onChange={(v) => up({ source: v as SourceKey })} />
        <TextField label="Who said it" value={c.saidBy} max={80} onChange={(v) => up({ saidBy: v })} />
      </div>
      <TextField label="In plain words" value={c.summary} max={240} onChange={(v) => up({ summary: v })} />
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField label="Who they say they are" value={c.speakerOrgType} options={ORG_TYPES.map((t) => [t, ORG_TYPE_LABEL[t]])} onChange={(v) => up({ speakerOrgType: v as DraftClaim["speakerOrgType"] })} />
        <SelectField label="What they asked for" value={c.requestedAction} options={REQUESTED_ACTIONS.map((a) => [a, ACTION_LABEL[a]])} onChange={(v) => up({ requestedAction: v as DraftClaim["requestedAction"] })} />
      </div>
      <details className="rounded-lg bg-sunk p-3">
        <summary className="cursor-pointer font-semibold">More details (optional)</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <TextField label="Organisation name" value={c.speakerOrgName ?? ""} max={100} onChange={(v) => up({ speakerOrgName: v || null })} />
          <SelectField label="Payment method" value={c.paymentMethod} options={PAYMENT_METHODS.map((m) => [m, METHOD_LABEL[m]])} onChange={(v) => up({ paymentMethod: v as DraftClaim["paymentMethod"] })} />
          <TextField label="A real person who could confirm it (optional)" value={c.namedPerson ?? ""} max={80} onChange={(v) => up({ namedPerson: v || null })} />
        </div>
      </details>
      <button type="button" className="btn btn-quiet justify-self-start" onClick={onRemove}>
        Remove this claim
      </button>
    </fieldset>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4">
      <div>
        <h2 className="text-[1.35rem] font-bold">{title}</h2>
        {hint && <p className="text-ink-soft">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function TextField({
  label,
  value,
  max,
  placeholder,
  inputMode,
  onChange,
}: {
  label: string;
  value: string;
  max: number;
  placeholder?: string;
  inputMode?: "decimal" | "text";
  onChange: (v: string) => void;
}) {
  return (
    <label className="grid gap-1">
      <span className="font-semibold">{label}</span>
      <input className="field" value={value} maxLength={max} placeholder={placeholder} inputMode={inputMode} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function SelectField({ label, value, options, onChange }: { label: string; value: string; options: (readonly [string, string])[] | [string, string][]; onChange: (v: string) => void }) {
  return (
    <label className="grid gap-1">
      <span className="font-semibold">{label}</span>
      <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </label>
  );
}

export function BreakGlyph() {
  return (
    <svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path d="M10 1 V7 M10 13 V19" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M6 9 L14 7 M6 13 L14 11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
