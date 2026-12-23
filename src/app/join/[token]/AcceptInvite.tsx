"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { acceptInviteAction } from "@/app/people/actions";

export function AcceptInvite({ token, label, signedIn }: { token: string; label: string; signedIn: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-2">
      <button
        type="button"
        className="btn btn-primary btn-big justify-self-start"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await acceptInviteAction(token);
            if (!r.ok) return setError(r.error);
            router.push("/people?joined=1");
            router.refresh();
          })
        }
      >
        {pending ? "One moment…" : label}
      </button>
      {!signedIn && <p className="text-[1rem] text-ink-soft">No password needed. This phone stays signed in.</p>}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
