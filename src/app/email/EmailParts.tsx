"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { answerMeantAction, removeEmailCheckAction, replaceAddressAction } from "./actions";

export function AddressBox({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="grid gap-3">
      <p className="card break-all p-4 font-mono text-[1.15rem]" aria-label="Your forwarding address">
        {address}
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="btn btn-primary btn-big"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(address);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? "Copied" : "Copy the address"}
        </button>
        {!confirm ? (
          <button type="button" className="btn btn-quiet btn-big" onClick={() => setConfirm(true)}>
            Get a new address
          </button>
        ) : (
          <span className="flex flex-wrap items-center gap-3">
            <span>The old address will stop working.</span>
            <button
              type="button"
              className="btn btn-big"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await replaceAddressAction();
                  if (!r.ok) setError(r.error);
                  setConfirm(false);
                })
              }
            >
              Yes, give me a new one
            </button>
            <button type="button" className="btn btn-quiet btn-big" onClick={() => setConfirm(false)}>
              Keep this one
            </button>
          </span>
        )}
      </div>
      <p role="status" className="sr-only">
        {copied ? "Copied" : ""}
      </p>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function MeantQuestion({ id, meant }: { id: string; meant: string | null }) {
  const [pending, start] = useTransition();
  if (meant === "yes") return <p>You said you meant to make this payment. Nothing else to do.</p>;
  if (meant === "no")
    return (
      <p>
        You said you didn&apos;t mean to make this payment.{" "}
        <Link href="/emergency" className="font-semibold">
          Go to Help now: what to do first
        </Link>
      </p>
    );
  return (
    <fieldset className="grid gap-2">
      <legend className="font-semibold">This looks like a payment alert. Did you mean to make this payment?</legend>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-big" disabled={pending} onClick={() => start(async () => void (await answerMeantAction(id, "yes")))}>
          Yes
        </button>
        <button
          type="button"
          className="btn btn-big"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await answerMeantAction(id, "no");
              window.location.assign("/emergency");
            })
          }
        >
          No
        </button>
      </div>
    </fieldset>
  );
}

export function RemoveResult({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className="btn btn-quiet" disabled={pending} onClick={() => start(async () => void (await removeEmailCheckAction(id)))}>
      Remove
    </button>
  );
}
