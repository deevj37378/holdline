"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { acceptInviteAction } from "@/app/people/actions";
import { useT } from "@/components/LangProvider";

export function AcceptInvite({ token, label, signedIn }: { token: string; label: string; signedIn: boolean }) {
  const router = useRouter();
  const t = useT();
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
            // Signing in re-renders this page, which then shows the next step (and the code, if there is one).
            if (!r.code) router.push("/people?joined=1");
            router.refresh();
          })
        }
      >
        {pending ? t("One moment…") : label}
      </button>
      {!signedIn && <p>{t("Accepting signs you in on this phone. No password needed, and it stays signed in.")}</p>}
      {error && (
        <p role="alert" className="text-danger">
          {t(error)}
        </p>
      )}
    </div>
  );
}

/** What a new contact reads out when the older person calls them. */
export function ShowCode({ code }: { code: string }) {
  const t = useT();
  return (
    <div role="status" className="card grid gap-3 border-2 border-ink p-5">
      <p className="text-[1.3rem] font-bold">{t("One more step")}</p>
      <p>{t("They'll call you to check it's really you. When they ask, read them this code:")}</p>
      <p className="text-[2.4rem] font-bold tracking-[0.2em]" aria-label={code.split("").join(" ")}>
        {code.slice(0, 3)} {code.slice(3)}
      </p>
      <p>{t("Only read it to them, on a call. You can see it again on My people until they've typed it in.")}</p>
      <Link href="/people?joined=1" className="btn btn-primary btn-big justify-self-start">
        {t("Go to My people")}
      </Link>
    </div>
  );
}
