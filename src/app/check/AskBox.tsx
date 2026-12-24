"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CheckView } from "@/lib/check/present";
import { askAction } from "@/app/people/actions";
import { useT } from "@/components/LangProvider";

export type AskPerson = { id: string; name: string };

/** "Ask someone I trust": one tap sends this check to one person (then the next) or to everyone. */
export function AskBox({ people, view, text, kind }: { people: AskPerson[]; view: CheckView; text: string; kind: "message" | "call" | "payment" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const t = useT();

  if (!people.length)
    return (
      <section aria-labelledby="askbox-h" className="card grid gap-2 p-5">
        <h3 id="askbox-h" className="text-[1.3rem] font-bold">
          {t("Not sure? Ask someone you trust")}
        </h3>
        <p>{t("Add up to three people. Then one tap sends them a check like this, and their answer appears here.")}</p>
        <Link href="/people" className="btn btn-quiet btn-big justify-self-start">
          {t("Add someone I trust")}
        </Link>
      </section>
    );

  const send = (mode: "one_by_one" | "all", firstRowId?: string) =>
    start(async () => {
      setError(null);
      const payload = {
        text,
        kind,
        result: view.result,
        heading: view.heading,
        reasons: view.reasons.slice(0, 5).map((r) => ({ text: r.text, quote: r.quote })),
        action: view.action,
      };
      const r = await askAction({ payload, mode, firstRowId });
      if (!r.ok) return setError(r.error);
      router.push(`/asks/${r.id}`);
    });

  return (
    <section aria-labelledby="askbox-h" className="card grid gap-3 p-5">
      <h3 id="askbox-h" className="text-[1.3rem] font-bold">
        {t("Not sure? Ask someone you trust")}
      </h3>
      <p className="text-ink-soft">
        {kind === "payment"
          ? t("They'll see your answers about the payment and the reasons above.")
          : kind === "message"
            ? t("They'll see this message and the reasons above, not any picture you added.")
            : t("They'll see your answers about the call and the reasons above.")}
      </p>
      <div className="grid gap-3">
        {people.map((p) => (
          <button key={p.id} type="button" className="btn btn-primary btn-big justify-start text-left" disabled={pending} onClick={() => send("one_by_one", p.id)}>
            {t("Ask {name}", { name: p.name })}
          </button>
        ))}
        {people.length > 1 && (
          <button type="button" className="btn btn-quiet btn-big justify-start text-left" disabled={pending} onClick={() => send("all")}>
            {t("Ask everyone at once")}
          </button>
        )}
      </div>
      {people.length > 1 && <p className="text-ink-soft">{t("If the first person doesn't answer within 10 minutes, the next one is asked.")}</p>}
      {pending && <p role="status">{t("Sending…")}</p>}
      {error && (
        <p role="alert" className="text-danger">
          {t(error)}
        </p>
      )}
    </section>
  );
}
