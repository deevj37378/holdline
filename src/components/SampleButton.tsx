"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { createSampleAction } from "@/app/sample/actions";

/** Opens a private copy of the sample case. No sign-up: a guest session is started if needed. */
export function SampleButton({
  className = "btn btn-quiet text-[1.1rem]",
}: {
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const s = await authClient.getSession();
            if (!s.data) {
              const g = await authClient.signIn.anonymous();
              if (g.error) {
                setError("We couldn't start a session. Please try again.");
                setBusy(false);
                return;
              }
            }
            const r = await createSampleAction();
            if (!r.ok) {
              setError(r.error);
              setBusy(false);
              return;
            }
            router.push(`/cases/${r.caseId}`);
          } catch {
            setError(
              "The sample case couldn't be opened just now. Please try again.",
            );
            setBusy(false);
          }
        }}
      >
        {busy ? "Opening the sample…" : "See a sample case"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
