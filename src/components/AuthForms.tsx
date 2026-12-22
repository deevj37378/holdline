"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function GuestButton({ next = "/cases" }: { next?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        className="btn btn-accent w-full sm:w-auto"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const res = await authClient.signIn.anonymous();
          if (res.error) {
            setError(res.error.message ?? "That didn't work. Please try again.");
            setBusy(false);
            return;
          }
          router.push(next);
          router.refresh();
        }}
      >
        {busy ? "Starting…" : "Continue without an account"}
      </button>
      {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
    </div>
  );
}

export function EmailAuthForm({ mode, next = "/cases" }: { mode: "sign-in" | "sign-up"; next?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const email = String(f.get("email") ?? "").trim();
        const password = String(f.get("password") ?? "");
        const name = String(f.get("name") ?? "").trim() || email.split("@")[0];
        setBusy(true);
        setError(null);
        const res =
          mode === "sign-in"
            ? await authClient.signIn.email({ email, password })
            : await authClient.signUp.email({ email, password, name });
        if (res.error) {
          setError(res.error.message ?? "That didn't work. Please check and try again.");
          setBusy(false);
          return;
        }
        router.push(next);
        router.refresh();
      }}
    >
      {mode === "sign-up" && (
        <label className="grid gap-1">
          <span className="font-semibold">Your first name</span>
          <input name="name" className="field" autoComplete="given-name" maxLength={60} />
        </label>
      )}
      <label className="grid gap-1">
        <span className="font-semibold">Email</span>
        <input name="email" type="email" required className="field" autoComplete="email" maxLength={254} />
      </label>
      <label className="grid gap-1">
        <span className="font-semibold">Password</span>
        <input
          name="password"
          type="password"
          required
          minLength={10}
          maxLength={128}
          className="field"
          autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
          aria-describedby={mode === "sign-up" ? "pw-hint" : undefined}
        />
        {mode === "sign-up" && <span id="pw-hint" className="text-[0.9rem] text-ink-soft">At least 10 characters.</span>}
      </label>
      {error && <p role="alert" className="text-danger">{error}</p>}
      <button className="btn btn-primary" disabled={busy}>
        {busy ? "Please wait…" : mode === "sign-in" ? "Sign in" : "Create account"}
      </button>
    </form>
  );
}

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn btn-quiet"
      onClick={async () => {
        await authClient.signOut();
        router.push("/");
        router.refresh();
      }}
    >
      Sign out
    </button>
  );
}
