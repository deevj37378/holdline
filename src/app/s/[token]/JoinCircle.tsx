"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { joinAction } from "../actions";

export function JoinCircle({ token, asker }: { token: string; asker: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="grid gap-5">
      <h1 className="text-[1.9rem] font-bold">{asker} has asked you to help</h1>
      <p>You&apos;ll be able to see the case, add notes and take on tasks. Only press Join if you know {asker}.</p>
      <label className="grid gap-1">
        <span className="font-semibold">Your first name</span>
        <input className="field" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
      </label>
      {error && <p role="alert" className="text-danger">{error}</p>}
      <button
        type="button"
        className="btn btn-accent justify-self-start"
        disabled={pending || !name.trim()}
        onClick={() =>
          start(async () => {
            setError(null);
            let r = await joinAction(token, name);
            if (!r.ok && "needSignIn" in r) {
              const g = await authClient.signIn.anonymous();
              if (g.error) {
                setError("We couldn't start a session. Please try again.");
                return;
              }
              r = await joinAction(token, name);
            }
            if (r.ok && "caseId" in r) router.push(`/cases/${r.caseId}`);
            else setError("This invitation isn't working. It may have been used already or turned off.");
          })
        }
      >
        {pending ? "Joining…" : "Join"}
      </button>
    </div>
  );
}
