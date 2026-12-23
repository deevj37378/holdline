"use client";

import { useState } from "react";
import { checkPassword } from "@/lib/protect/pwned";

type State = { kind: "idle" } | { kind: "busy" } | { kind: "found"; count: number } | { kind: "clear" } | { kind: "failed" };

/** The password is hashed here, in the browser. Only 5 characters of the hash are sent, and nothing is saved. */
export function PasswordCheck() {
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [state, setState] = useState<State>({ kind: "idle" });

  async function run(e: React.FormEvent) {
    e.preventDefault();
    if (!pw) return;
    setState({ kind: "busy" });
    const r = await checkPassword(pw);
    setPw("");
    setState(!r.ok ? { kind: "failed" } : r.count > 0 ? { kind: "found", count: r.count } : { kind: "clear" });
  }

  return (
    <form method="post" onSubmit={run} className="grid gap-4">
      <label className="grid gap-2">
        <span className="font-semibold">Type a password you use</span>
        <input
          type={show ? "text" : "password"}
          className="field text-[1.25rem]"
          value={pw}
          onChange={(e) => {
            setPw(e.target.value);
            if (state.kind !== "busy") setState({ kind: "idle" });
          }}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
      </label>
      <label className="choice">
        <input type="checkbox" className="h-5 w-5" checked={show} onChange={(e) => setShow(e.target.checked)} />
        Show what I typed
      </label>
      <button type="submit" className="btn btn-primary btn-big justify-self-start" disabled={!pw || state.kind === "busy"}>
        {state.kind === "busy" ? "Checking…" : "Check this password"}
      </button>
      <div role="status" aria-live="polite">
        {state.kind === "found" && (
          <div className="card border-2 border-danger bg-danger-bg p-4">
            <p className="text-[1.25rem] font-bold text-danger">
              <span aria-hidden="true">✕ </span>This password has leaked.
            </p>
            <p className="mt-1">
              It is on lists of stolen passwords ({state.count.toLocaleString()} time{state.count === 1 ? "" : "s"}). Change it everywhere you use it, starting with your email, and
              don&apos;t use it again.
            </p>
          </div>
        )}
        {state.kind === "clear" && (
          <div className="card border-2 border-ok bg-ok-bg p-4">
            <p className="text-[1.25rem] font-bold text-ok">It isn&apos;t on the lists of stolen passwords.</p>
            <p className="mt-1">That doesn&apos;t make it strong. A long password you use only once, or a passkey, is best.</p>
          </div>
        )}
        {state.kind === "failed" && (
          <p className="card border-line bg-sunk p-4">We couldn&apos;t reach the lists of stolen passwords just now, so nothing was checked. Please try again later.</p>
        )}
      </div>
      <p className="text-[1rem] text-ink-soft">
        We check it against lists of stolen passwords from{" "}
        <a href="https://haveibeenpwned.com/Passwords" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center">
          Have I Been Pwned
        </a>
        . Your password never leaves this phone, and nothing is saved.
      </p>
    </form>
  );
}
