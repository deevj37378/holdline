"use client";
import { useState, useTransition } from "react";
import { ShareBox } from "@/components/ShareBox";
import { createPeopleCheckAction, createTogetherAction } from "./share-actions";

export function AskPerson({ caseId, claimId, name, suggestion }: { caseId: string; claimId: string; name: string; suggestion: string }) {
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState(name);
  const [q, setQ] = useState(suggestion);
  const [res, setRes] = useState<{ url: string; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (res) return <ShareBox url={res.url} message={res.message} />;
  if (!open)
    return (
      <button type="button" className="btn btn-quiet" onClick={() => setOpen(true)}>
        Send {name} a question
      </button>
    );
  return (
    <div className="grid gap-3 rounded-lg bg-sunk p-3">
      <label className="grid gap-1">
        <span className="font-semibold">Who you&apos;re asking</span>
        <input className="field" value={who} maxLength={60} onChange={(e) => setWho(e.target.value)} />
      </label>
      <label className="grid gap-1">
        <span className="font-semibold">One plain question (they&apos;ll see only this)</span>
        <textarea className="field" rows={2} maxLength={300} value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {error && <p role="alert" className="text-danger">{error}</p>}
      <button
        type="button"
        className="btn btn-primary justify-self-start"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await createPeopleCheckAction(caseId, claimId, who, q);
            if (r.ok) setRes(r);
            else setError(r.error);
          })
        }
      >
        {pending ? "Making the link…" : "Make the link"}
      </button>
    </div>
  );
}

export function CheckTogetherMaker({ caseId, name }: { caseId: string; name: string }) {
  const [res, setRes] = useState<{ url: string; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (res) return <ShareBox url={res.url} message={res.message} />;
  return (
    <div className="grid gap-2">
      {error && <p role="alert" className="text-danger">{error}</p>}
      <button
        type="button"
        className="btn btn-primary justify-self-start"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await createTogetherAction(caseId, name);
            if (r.ok) setRes(r);
            else setError(r.error);
          })
        }
      >
        {pending ? "Making the link…" : `Make a link for ${name}`}
      </button>
    </div>
  );
}
