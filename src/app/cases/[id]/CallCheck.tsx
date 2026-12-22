"use client";
import { useState, useTransition } from "react";
import { recordCallAction } from "./circle-actions";

/** "Call it yourself": record a call made on a number the family found themselves. */
export function CallCheck({ caseId, claimId, org, me }: { caseId: string; claimId: string; org: string | null; me: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  if (saved) return <p className="font-semibold" role="status">Saved. The check is on this claim now.</p>;
  if (!open)
    return (
      <button type="button" className="btn btn-quiet" onClick={() => setOpen(true)}>
        I called to check
      </button>
    );
  return (
    <form
      className="grid gap-3 rounded-lg bg-sunk p-3"
      action={(f) =>
        start(async () => {
          const r = await recordCallAction(caseId, claimId, f);
          if (r.ok) setSaved(true);
          else setError(r.error);
        })
      }
    >
      <p className="text-[0.95rem]">
        Use a number you found yourself{org ? `, for example on the back of the card or ${org}'s own website` : ", such as on the back of a card or an official website"}. Never one from the message or the caller.
      </p>
      <label className="grid gap-1"><span className="font-semibold">Who called</span><input name="caller" className="field" defaultValue={me} maxLength={60} /></label>
      <label className="grid gap-1"><span className="font-semibold">Number you called</span><input name="number" className="field" required maxLength={40} inputMode="tel" /></label>
      <label className="grid gap-1"><span className="font-semibold">Where you found the number</span><input name="foundWhere" className="field" required maxLength={120} placeholder="e.g. back of Mum's bank card" /></label>
      <label className="grid gap-1"><span className="font-semibold">What they said (optional)</span><textarea name="whatWasSaid" className="field" rows={2} maxLength={1000} /></label>
      <fieldset>
        <legend className="font-semibold">Did they say this is true?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {([["confirmed", "Yes, it's true"], ["denied", "No, it's not true"], ["unclear", "No clear answer"]] as const).map(([v, l]) => (
            <label key={v} className="choice"><input type="radio" name="result" value={v} required className="h-5 w-5" />{l}</label>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert" className="text-danger">{error}</p>}
      <button className="btn btn-primary justify-self-start" disabled={pending}>{pending ? "Saving…" : "Save the call"}</button>
    </form>
  );
}
