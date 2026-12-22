"use client";
import { useState, useTransition } from "react";
import { addAccountAction, addFactAction } from "./share-actions";
import { FACT_FIELDS, FACT_LABEL } from "@/lib/story/compare";

export function AddAccountForm({ caseId, personName }: { caseId: string; personName: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="mt-3 grid gap-3"
      action={(f) =>
        start(async () => {
          setError(null);
          const r = await addAccountAction(caseId, f);
          if (!r.ok) return setError(r.error);
          setMsg(r.aiMessage ? `Added. ${r.aiMessage} You can add the details by hand below.` : "Added. Any details that differ from earlier accounts will show above.");
          (document.getElementById("acc-text") as HTMLTextAreaElement | null)?.form?.reset();
        })
      }
    >
      <label className="grid gap-1">
        <span className="font-semibold">Who said it</span>
        <input name="givenBy" className="field" defaultValue={personName} maxLength={80} required />
      </label>
      <label className="grid gap-1">
        <span className="font-semibold">Who they said it to (optional)</span>
        <input name="givenTo" className="field" maxLength={80} placeholder="e.g. my brother Sam" />
      </label>
      <label className="grid gap-1">
        <span className="font-semibold">When (optional)</span>
        <input name="occurredOn" className="field" maxLength={60} placeholder="e.g. Sunday lunch" />
      </label>
      <fieldset>
        <legend className="font-semibold">What is it?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          <label className="choice"><input type="radio" name="kind" value="told_to_family" defaultChecked className="h-5 w-5" />What they told someone</label>
          <label className="choice"><input type="radio" name="kind" value="message" className="h-5 w-5" />A message they got</label>
        </div>
      </fieldset>
      <label className="grid gap-1">
        <span className="font-semibold">What was said, as close to their words as you can</span>
        <textarea id="acc-text" name="text" className="field" rows={4} maxLength={20000} required />
      </label>
      {error && <p role="alert" className="text-danger">{error}</p>}
      {msg && <p role="status" className="font-semibold">{msg}</p>}
      <button className="btn btn-primary justify-self-start" disabled={pending}>{pending ? "Adding…" : "Add this account"}</button>
    </form>
  );
}

export function AddFactForm({ caseId, accounts }: { caseId: string; accounts: { id: string; label: string }[] }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  if (accounts.length === 0) return null;
  return (
    <details className="mt-4">
      <summary className="cursor-pointer font-semibold">Add a detail by hand</summary>
      <form
        className="mt-3 grid gap-3"
        action={(f) =>
          start(async () => {
            setMsg(null);
            const r = await addFactAction(caseId, f);
            const said = String(f.get("value") || f.get("quote") || "").slice(0, 60);
            setMsg(r.ok ? { ok: true, text: `Added “${said}”.` } : { ok: false, text: r.error });
          })
        }
      >
        <label className="grid gap-1">
          <span className="font-semibold">Which account</span>
          <select name="accountId" className="field">
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="font-semibold">What kind of detail</span>
          <select name="field" className="field">
            {FACT_FIELDS.map((f) => <option key={f} value={f}>{FACT_LABEL[f]}</option>)}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="font-semibold">The exact words from that account</span>
          <input name="quote" className="field" maxLength={500} required />
        </label>
        <label className="grid gap-1">
          <span className="font-semibold">In short (optional)</span>
          <input name="value" className="field" maxLength={200} placeholder="e.g. Tom" />
        </label>
        {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "font-semibold" : "text-danger"}>{msg.text}</p>}
        <button className="btn btn-primary justify-self-start" disabled={pending}>Add the detail</button>
      </form>
    </details>
  );
}
