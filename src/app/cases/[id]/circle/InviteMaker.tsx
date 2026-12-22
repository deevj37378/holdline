"use client";
import { useState, useTransition } from "react";
import { ShareBox } from "@/components/ShareBox";
import { createInviteAction } from "../share-actions";

export function InviteMaker({ caseId }: { caseId: string }) {
  const [who, setWho] = useState("");
  const [res, setRes] = useState<{ url: string; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (res) return <ShareBox url={res.url} message={res.message} note="Whoever joins with this link can see and add to the whole case. Send it only to someone you trust." onDone={() => { setRes(null); setWho(""); }} />;
  return (
    <div className="card grid gap-3 p-4">
      <label className="grid gap-1">
        <span className="font-semibold">Invite a helper</span>
        <input className="field" value={who} maxLength={60} placeholder="Their name, e.g. Sam" onChange={(e) => setWho(e.target.value)} />
      </label>
      {error && <p role="alert" className="text-danger">{error}</p>}
      <button
        type="button"
        className="btn btn-primary justify-self-start"
        disabled={pending || !who.trim()}
        onClick={() => start(async () => {
          const r = await createInviteAction(caseId, who);
          if (r.ok) setRes(r);
          else setError(r.error);
        })}
      >
        {pending ? "Making the link…" : "Make an invite link"}
      </button>
    </div>
  );
}
