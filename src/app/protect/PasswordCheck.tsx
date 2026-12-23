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
    <form onSubmit={run} className="grid gap-4">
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
              It appears {state.count.toLocaleString()} time{state.count === 1 ? "" : "s"} in known data breaches. Criminals try these first. Change it everywhere you use it,
              starting with your email, and don&apos;t use it again.
            </p>
            <a
              href="#job-change_password"
              className="btn btn-primary btn-big mt-3"
              onClick={() => {
                const d = document.querySelector<HTMLDetailsElement>("#job-change_password details");
                if (d) d.open = true;
              }}
            >
              Go to the job: change this password
            </a>
          </div>
        )}
        {state.kind === "clear" && (
          <div className="card border-2 border-ok bg-ok-bg p-4">
            <p className="text-[1.25rem] font-bold text-ok">Not found in known breaches.</p>
            <p className="mt-1">That doesn&apos;t make it strong. A long password you use only once, or a passkey, is best.</p>
          </div>
        )}
        {state.kind === "failed" && (
          <p className="card border-line bg-sunk p-4">We couldn&apos;t reach the breach list just now, so nothing was checked. Please try again later.</p>
        )}
      </div>
    </form>
  );
}
