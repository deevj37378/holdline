"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import type { CaseConsent } from "@/lib/people/asks";
import { requestCaseAction } from "@/app/people/actions";
import { useT } from "@/components/LangProvider";

/**
 * For a trusted person: keep what they were sent as a case, but only once the older person agrees
 * on their own phone. Without that, they can start a case from what they know themselves.
 */
export function CaseFromAsk({ askId, holderName, consent }: { askId: string; holderName: string; consent: CaseConsent }) {
  const [state, setState] = useState(consent);
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const own = (
    <Link href="/cases/new" className="btn btn-quiet justify-self-start">
      {t("Start a case from what I know myself")}
    </Link>
  );
  return (
    <section aria-labelledby="keep-h" className="card grid gap-3 p-5">
      <h2 id="keep-h" className="text-[1.3rem] font-bold">
        {t("Worried this is bigger than one message?")}
      </h2>
      {state === "yes" ? (
        <>
          <p>{t("{name} agreed. You can start a private case with what they sent, and invite others to help.", { name: holderName })}</p>
          <Link href={`/cases/new?ask=${askId}`} className="btn btn-primary btn-big justify-self-start">
            {t("Start a case from this")}
          </Link>
        </>
      ) : state === "no" ? (
        <>
          <p>{t("{name} would rather you didn't keep it. That's their choice. You can still keep notes of what you know yourself.", { name: holderName })}</p>
          {own}
        </>
      ) : state === "asked" ? (
        <>
          <p role="status">{t("We've asked {name}. They'll see the question on their own phone when they open HoldLine. Nothing is kept until they say yes.", { name: holderName })}</p>
          {own}
        </>
      ) : (
        <>
          <p>
            {t("A case is a private file where you can keep track of what's happening, check what they're being told, and plan a calm conversation. To keep what {name} sent you, they need to agree on their own phone first.", { name: holderName })}
          </p>
          <button
            type="button"
            className="btn btn-primary btn-big justify-self-start"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const r = await requestCaseAction(askId).catch(() => ({ ok: false as const, error: "That didn't work. Please try again." }));
                if (r.ok) setState("asked");
                else setError(r.error);
              })
            }
          >
            {t("Ask {name} if I can keep it", { name: holderName })}
          </button>
          {own}
        </>
      )}
      {error && <p role="alert">{t(error)}</p>}
    </section>
  );
}
