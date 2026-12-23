"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ShareBox } from "@/components/ShareBox";
import { authClient } from "@/lib/auth-client";
import { confirmContactAction, createInviteAction, isItYouAction, lostAccessAction, passkeyAddedAction, removeConnectionAction, revokeInviteAction, setAlertAction } from "./actions";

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
    <form method="post"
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
        <span className="font-semibold">{holder ? "What do you call them? (for example Anna)" : "What do you call them? (for example Mum)"}</span>
        <input className="field" value={toName} onChange={(e) => setTo(e.target.value)} maxLength={40} required autoComplete="off" />
      </label>
      <label className="grid gap-1">
        <span className="font-semibold">{holder ? "What do they call you? (for example Mum)" : "What do they call you? (for example Anna)"}</span>
        <input className="field" value={fromName} onChange={(e) => setFrom(e.target.value)} maxLength={40} required autoComplete="off" />
      </label>
      <Err text={error} />
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-primary btn-big" disabled={pending}>
          {pending ? "Making the link…" : "Make the link"}
        </button>
        <button type="button" className="btn btn-quiet btn-big" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** One of the older person's trusted people. */
export function TrustedPerson({ id, name, alertOnStop, confirmed, confirmBy, code: shownCode }: { id: string; name: string; alertOnStop: boolean; confirmed: boolean; confirmBy: string; code: string | null }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (f: () => Promise<{ ok: boolean; error?: string; id?: string }>, after?: (r: { id?: string }) => void) =>
    start(async () => {
      setError(null);
      setDone(null);
      try {
        const r = await f();
        if (!r.ok) return setError(r.error ?? "That didn't work. Please try again.");
        if (after) after(r);
        else router.refresh();
      } catch {
        setError("That didn't work. Check your connection and try again.");
      }
    });

  return (
    <li className="card grid gap-3 p-4">
      <p className="text-[1.3rem] font-bold">{name}</p>
      {!confirmed && confirmBy === "contact" ? (
        <div className="grid gap-1">
          <p>{name} will call you to check it&apos;s really you. When they ask, read them this code:</p>
          {shownCode && <CodeDigits code={shownCode} />}
        </div>
      ) : !confirmed ? (
        <form method="post"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => confirmContactAction(id, code));
          }}
        >
          <p>
            {name} accepted. To check it&apos;s really them, call {name} on the number you already have and ask for the 6-digit code on their screen.
          </p>
          <label className="grid gap-1">
            <span className="font-semibold">The code {name} reads to you</span>
            <input className="field max-w-[12rem] text-[1.4rem] tracking-[0.2em]" inputMode="numeric" autoComplete="off" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <button className="btn btn-primary btn-big justify-self-start" disabled={pending || code.replace(/\D/g, "").length !== 6}>
            Confirm {name}
          </button>
          <p>Until then, {name} isn&apos;t asked or told anything.</p>
        </form>
      ) : (
        <>
          <button
            type="button"
            className="btn btn-primary btn-big justify-start text-left"
            disabled={pending}
            onClick={() => run(() => isItYouAction(id), (r) => router.push(`/asks/${r.id}`))}
          >
            Ask {name}: are you contacting me right now?
          </button>
          <label className="choice min-h-14">
            <input
              type="checkbox"
              className="h-6 w-6"
              checked={alertOnStop}
              disabled={pending}
              onChange={(e) => {
                const on = e.target.checked;
                run(() => setAlertAction(id, on), () => {
                  setDone(on ? `${name} will now be told when a check says Stop.` : `${name} won't be told any more.`);
                  router.refresh();
                });
              }}
            />
            <span>
              Tell {name} when a check says Stop
              <span className="block">They&apos;re told the result and whether it was a message or a call, never what it said.</span>
            </span>
          </label>
        </>
      )}
      {done && <p role="status">{done}</p>}
      {!confirming ? (
        <button type="button" className="btn btn-quiet btn-big justify-self-start" onClick={() => setConfirming(true)}>
          Remove {name}
        </button>
      ) : (
        <div className="grid gap-3 rounded-lg border-2 border-line p-3">
          <p>
            Remove {name}? They won&apos;t be able to see anything you send after this. If someone you don&apos;t know asked you to remove your people, that&apos;s a
            warning sign: talk to {name} first.
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-quiet btn-big" disabled={pending} onClick={() => run(() => removeConnectionAction(id))}>
              Yes, remove {name}
            </button>
            <button type="button" className="btn btn-primary btn-big" onClick={() => setConfirming(false)}>
              Keep {name}
            </button>
          </div>
        </div>
      )}
      <Err text={error} />
    </li>
  );
}

export function HelpingPerson({ id, name, code, confirmed, confirmBy }: { id: string; name: string; code: string | null; confirmed: boolean; confirmBy: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [lost, setLost] = useState<{ url: string; message: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <li className="card grid gap-3 p-4">
      <p className="text-[1.3rem] font-bold">{name}</p>
      {!confirmed && confirmBy === "contact" ? (
        <form method="post"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setError(null);
              const r = await confirmContactAction(id, typed).catch(() => ({ ok: false as const, error: "That didn't work. Please try again." }));
              if (!r.ok) return setError(r.error);
              router.refresh();
            });
          }}
        >
          <p>{name} accepted your link on a new phone. Call {name} on the number you already have and ask for the 6-digit code on their screen.</p>
          <label className="grid gap-1">
            <span className="font-semibold">The code {name} reads to you</span>
            <input className="field max-w-[12rem] text-[1.4rem] tracking-[0.2em]" inputMode="numeric" autoComplete="off" maxLength={7} value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
          <button className="btn btn-primary btn-big justify-self-start" disabled={pending || typed.replace(/\D/g, "").length !== 6}>
            Confirm it&apos;s {name}
          </button>
        </form>
      ) : code ? (
        <div className="grid gap-1">
          <p>{name} will call you to check it&apos;s really you. When they ask, read them this code:</p>
          <CodeDigits code={code} />
        </div>
      ) : (
        <>
          <p className="text-ink-soft">You see only what {name} chooses to send you.</p>
          {lost ? (
            <ShareBox
              message={lost.message}
              url={lost.url}
              note={`Send this to ${name}. When they've accepted, call them and type the code they read to you.`}
              terms="It can be used once and stops working after 7 days. It starts a new, empty account for them; their old account isn't opened, moved or deleted, and you can't get into it."
              onDone={() => setLost(null)}
            />
          ) : (
            <details className="rounded-lg border-2 border-line p-3">
              <summary className="cursor-pointer font-semibold">{name} has lost access to HoldLine</summary>
              <div className="mt-3 grid gap-3">
                <p>
                  You can send {name} a fresh link. It starts a new, empty account on their phone, connected to you. Their old account isn&apos;t opened, moved or
                  deleted, and you can&apos;t get into it. They can add their other people again.
                </p>
                <button
                  type="button"
                  className="btn btn-quiet btn-big justify-self-start"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      setError(null);
                      const r = await lostAccessAction(id).catch(() => ({ ok: false as const, error: "That didn't work. Please try again." }));
                      if (!r.ok) return setError(r.error);
                      setLost({ url: r.url, message: r.message });
                    })
                  }
                >
                  Make a fresh link for {name}
                </button>
              </div>
            </details>
          )}
        </>
      )}
      {!confirming ? (
        <button type="button" className="btn btn-quiet btn-big justify-self-start" onClick={() => setConfirming(true)}>
          Stop helping {name}
        </button>
      ) : (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="btn btn-quiet btn-big"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await removeConnectionAction(id).catch(() => ({ ok: false as const, error: "That didn't work. Please try again." }));
                if (!r.ok) return setError(r.error);
                router.refresh();
              })
            }
          >
            Yes, stop
          </button>
          <button type="button" className="btn btn-primary btn-big" onClick={() => setConfirming(false)}>
            Keep helping
          </button>
        </div>
      )}
      <Err text={error} />
    </li>
  );
}

export function PendingInvite({ id, toName, expires }: { id: string; toName: string; expires: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <li className="grid gap-2 border-b border-rule py-3">
      <span>
        Link for {toName}: not accepted yet. It works until {expires}.
      </span>
      <button
        type="button"
        className="btn btn-quiet btn-big justify-self-start"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await revokeInviteAction(id).catch(() => ({ ok: false as const, error: "That didn't work. Please try again." }));
            if (!r.ok) return setError(r.error);
            router.refresh();
          })
        }
      >
        Turn off the link for {toName}
      </button>
      <Err text={error} />
    </li>
  );
}

/** A passkey is the easy way back in on a new phone: no password, kept by the phone's own account. */
const LATER_KEY = "holdline.passkeyLater";
const LATER_MS = 14 * 86_400_000;
const subscribeNoop = () => () => {};
function deferredRecently() {
  try {
    return Date.now() - Number(localStorage.getItem(LATER_KEY) ?? 0) < LATER_MS;
  } catch {
    return false;
  }
}

export function PasskeyOffer({ justJoined = false }: { justJoined?: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);
  // "Not now" hides it for two weeks on this phone; straight after joining it always shows.
  const deferred = useSyncExternalStore(subscribeNoop, deferredRecently, () => false);
  if (hidden || (!justJoined && deferred)) return null;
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
      <button
        type="button"
        className="btn btn-quiet btn-big justify-self-start"
        onClick={() => {
          try {
            localStorage.setItem(LATER_KEY, String(Date.now()));
          } catch {}
          setHidden(true);
        }}
      >
        Not now
      </button>
      <p>Without a passkey or an email and password, you could lose this account if this phone is lost. Someone you trust can then help you start again.</p>
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}

function CodeDigits({ code }: { code: string }) {
  return (
    <p className="text-[2rem] font-bold tracking-[0.2em]" aria-label={code.split("").join(" ")}>
      {code.slice(0, 3)} {code.slice(3)}
    </p>
  );
}
