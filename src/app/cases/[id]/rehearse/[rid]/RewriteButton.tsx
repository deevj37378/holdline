"use client";
import { useState, useTransition } from "react";
import { rewriteAction } from "../actions";

export function RewriteButton({ caseId, rid }: { caseId: string; rid: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-2">
      <button
        type="button"
        className="btn btn-quiet"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await rewriteAction(caseId, rid);
            if (!r.ok) setError(r.error);
          })
        }
      >
        {pending ? "Rewriting…" : "Suggest a better way to say it"}
      </button>
      {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
    </div>
  );
}
