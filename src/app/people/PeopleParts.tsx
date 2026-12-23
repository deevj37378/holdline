"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ShareBox } from "@/components/ShareBox";
import { authClient } from "@/lib/auth-client";
import { createInviteAction, isItYouAction, passkeyAddedAction, removeConnectionAction, revokeInviteAction, setAlertAction } from "./actions";

function Err({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="text-danger">
      {text}
    </p>
  ) : null;
}

/** Make a link for someone. Nothing is connected until the other side presses Accept. */
export function AddPerson({ kind, startOpen = false }: { kind: "contact_invite" | "holder_invite"; startOpen?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(startOpen);
  const [fromName, setFrom] = useState("");
  const [toName, setTo] = useState("");
  const [made, setMade] = useState<{ url: string; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const holder = kind === "contact_invite";

  if (!open)
    return (
      <button type="button" className={`btn ${holder ? "btn-primary" : "btn-quiet"} btn-big justify-self-start`} onClick={() => setOpen(true)}>
        {holder ? "Add someone I trust" : "Set up HoldLine for someone"}
      </button>
    );

  if (made)
    return (
      <ShareBox
        message={made.message}
        url={made.url}
        note={holder ? "Nothing is shared until they open it and press Accept." : "Nothing happens until they open it on their own phone and press Accept."}
        onDone={() => {
          setMade(null);
          setOpen(false);
          setFrom("");
          setTo("");
          router.refresh();
        }}
      />
    );

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const r = await createInviteAction({ kind, fromName, toName });
          if (!r.ok) return setError(r.error);
          setMade({ url: r.url, message: r.message });
          router.refresh();
        });
      }}
    >
      <label className="grid gap-1">
        <span className="font-semibold">{holder ? "Their name, as you call them" : "Their name, as you call them (for example Mum)"}</span>
        <input className="field" value={toName} onChange={(e) => setTo(e.target.value)} maxLength={40} required autoComplete="off" />
      </label>
      <label className="grid gap-1">
        <span className="font-semibold">{holder ? "Your name, as they call you (for example Mum)" : "Your name, as they call you"}</span>
        <input className="field" value={fromName} onChange={(e) => setFrom(e.target.value)} maxLength={40} required autoComplete="off" />
      </label>
      <Err text={error} />
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-primary btn-big" disabled={pending}>
          {pending ? "Making the link…" : "Make the link"}
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** One of the older person's trusted people. */
export function TrustedPerson({ id, name, alertOnStop }: { id: string; name: string; alertOnStop: boolean }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (f: () => Promise<{ ok: boolean; error?: string; id?: string }>, after?: (r: { id?: string }) => void) =>
    start(async () => {
      setError(null);
      const r = await f();
      if (!r.ok) return setError(r.error ?? "That didn't work. Please try again.");
      if (after) after(r);
      else router.refresh();
    });

  return (
    <li className="card grid gap-3 p-4">
      <p className="text-[1.3rem] font-bold">{name}</p>
      <button
        type="button"
        className="btn btn-primary btn-big justify-start text-left"
        disabled={pending}
        onClick={() => run(() => isItYouAction(id), (r) => router.push(`/asks/${r.id}`))}
      >
        Is it really you, {name}?
      </button>
      <label className="choice">
        <input type="checkbox" className="h-6 w-6" checked={alertOnStop} disabled={pending} onChange={(e) => run(() => setAlertAction(id, e.target.checked))} />
        <span>
          Tell {name} when a check says Stop
          <span className="block text-[1rem] text-ink-soft">They&apos;ll be told the result and whether it was a message or a call, never what it said.</span>
        </span>
      </label>
      {!confirming ? (
        <button type="button" className="btn btn-quiet justify-self-start" onClick={() => setConfirming(true)}>
          Remove {name}
        </button>
      ) : (
        <div className="grid gap-3 rounded-lg border-2 border-line p-3">
          <p>
            Remove {name}? They won&apos;t be able to see anything you send after this. If someone you don&apos;t know asked you to remove your people, that&apos;s a
            warning sign: talk to {name} first.
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-quiet" disabled={pending} onClick={() => run(() => removeConnectionAction(id))}>
              Yes, remove {name}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setConfirming(false)}>
              Keep {name}
            </button>
          </div>
        </div>
      )}
      <Err text={error} />
    </li>
  );
}

export function HelpingPerson({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  return (
    <li className="card grid gap-3 p-4">
      <p className="text-[1.3rem] font-bold">{name}</p>
      <p className="text-ink-soft">You see only what {name} chooses to send you.</p>
      {!confirming ? (
        <button type="button" className="btn btn-quiet justify-self-start" onClick={() => setConfirming(true)}>
          Stop helping {name}
        </button>
      ) : (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-quiet"
            disabled={pending}
            onClick={() =>
              start(async () => {
                await removeConnectionAction(id);
                router.refresh();
              })
            }
          >
            Yes, stop
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setConfirming(false)}>
            Keep helping
          </button>
        </div>
      )}
    </li>
  );
}

export function PendingInvite({ id, toName, expires }: { id: string; toName: string; expires: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-b border-rule py-2">
      <span>
        Link for {toName} · not accepted yet · works until {expires}
      </span>
      <button
        type="button"
        className="btn btn-quiet"
        disabled={pending}
        onClick={() =>
          start(async () => {
            await revokeInviteAction(id);
            router.refresh();
          })
        }
      >
        Turn off
      </button>
    </li>
  );
}

/** A passkey is the easy way back in on a new phone: no password, kept by the phone's own account. */
export function PasskeyOffer() {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <section aria-labelledby="pk-h" className="card grid gap-3 p-5">
      <h2 id="pk-h" className="text-[1.4rem] font-bold">Getting back in</h2>
      <p>
        This phone stays signed in. If you change phones, a passkey lets you back in with your face, fingerprint or screen lock: no password to remember.
      </p>
      <button
        type="button"
        className="btn btn-primary btn-big justify-self-start"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setMsg(null);
          const r = await authClient.passkey.addPasskey({ name: "HoldLine" }).catch(() => ({ error: { message: "" } }));
          if (r && "error" in r && r.error) {
            setMsg("The passkey wasn't saved. You can try again, or add an email and password on the Account page instead.");
            setBusy(false);
            return;
          }
          const done = await passkeyAddedAction();
          setMsg(done.ok ? "Done. On a new phone, choose “Sign in with a passkey”." : done.error);
          setBusy(false);
          router.refresh();
        }}
      >
        {busy ? "One moment…" : "Make a passkey"}
      </button>
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}
