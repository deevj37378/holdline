"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteAccountAction, signOutEverywhereAction } from "./actions";

export function SignOutEverywhere({ guest = false }: { guest?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  if (guest && !sure)
    return (
      <div className="grid gap-2">
        <button type="button" className="btn btn-quiet btn-big justify-self-start" onClick={() => setSure(true)}>
          Sign out
        </button>
        <p className="text-ink-soft">You haven&apos;t added an email, so after signing out you may not be able to get back to your people and your list of checks.</p>
      </div>
    );
  return (
    <div className="grid gap-2">
      <button
        type="button"
        className="btn btn-quiet btn-big justify-self-start"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await signOutEverywhereAction();
            if (!r.ok) return setMsg(r.error);
            router.replace("/");
            router.refresh();
          })
        }
      >
        {guest ? "Yes, sign me out" : "Sign out everywhere"}
      </button>
      {guest ? (
        <button type="button" className="btn btn-primary btn-big justify-self-start" onClick={() => setSure(false)}>
          Stay signed in
        </button>
      ) : (
        <p className="text-ink-soft">This signs out every phone and computer, including this one.</p>
      )}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}

export function DeleteAccount({ cases, people }: { cases: number; people: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  if (!open)
    return (
      <button type="button" className="btn btn-quiet btn-big justify-self-start border-danger text-danger" onClick={() => setOpen(true)}>
        Delete my account
      </button>
    );
  return (
    <div className="grid gap-3 rounded-lg border-2 border-danger p-4">
      <p className="font-bold">This can&apos;t be undone. Deleting your account:</p>
      <ul className="grid list-disc gap-1 pl-6">
        <li>deletes your check history, your asks and answers, your check-up progress, reminders and alerts on your devices;</li>
        <li>
          deletes {cases === 1 ? "the case you started" : cases > 1 ? `the ${cases} cases you started` : "any case you started"}, with everything in it;
        </li>
        <li>removes you from other people&apos;s cases and deletes your notes there (what you added stays in their case, without your name);</li>
        <li>
          ends your connection with {people === 1 ? "the 1 person" : `the ${people} people`} you&apos;re connected with. They&apos;ll get an alert saying only that you&apos;re no longer connected.
        </li>
      </ul>
      <p className="font-semibold">If someone asked you to delete your account, that&apos;s a warning sign. Talk to someone you trust first.</p>
      <label htmlFor="del-confirm" className="font-semibold">
        Type DELETE to confirm
      </label>
      <input id="del-confirm" className="field text-[1.2rem]" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" autoCapitalize="characters" />
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="btn btn-big border-danger bg-danger text-white"
          disabled={pending || confirm.trim().toUpperCase() !== "DELETE"}
          onClick={() =>
            start(async () => {
              const r = await deleteAccountAction(confirm);
              if (!r.ok) return setMsg(r.error);
              router.replace("/?deleted=1");
              router.refresh();
            })
          }
        >
          {pending ? "Deleting…" : "Delete everything now"}
        </button>
        <button type="button" className="btn btn-quiet btn-big" onClick={() => setOpen(false)}>
          Keep my account
        </button>
      </div>
      {msg && <p role="alert">{msg}</p>}
    </div>
  );
}
