"use client";
import { useState, useSyncExternalStore } from "react";
import { useT } from "./LangProvider";

const noop = () => () => {};

/** Send a link from the relative's own phone, so it comes from someone the recipient knows. No email service. */
export function ShareBox({ message, url, note, terms, onDone }: { message: string; url: string; note: string; terms?: string; onDone?: () => void }) {
  const canShare = useSyncExternalStore(noop, () => typeof navigator !== "undefined" && "share" in navigator, () => false);
  const [copied, setCopied] = useState(false);
  const t = useT();
  const enc = encodeURIComponent(message);
  return (
    <div className="grid gap-3 rounded-lg border-2 border-dashed border-line p-3">
      <p className="font-semibold">{t("Send this from your phone:")}</p>
      <p className="break-words rounded bg-sunk p-2 text-[0.95rem]">{message}</p>
      <div className="flex flex-wrap gap-2">
        {canShare && (
          <button type="button" className="btn btn-primary" onClick={() => navigator.share({ text: message }).catch(() => {})}>
            {t("Share…")}
          </button>
        )}
        <a className="btn btn-quiet" href={`https://wa.me/?text=${enc}`} target="_blank" rel="noopener noreferrer">
          WhatsApp
        </a>
        <a className="btn btn-quiet" href={`sms:?&body=${enc}`}>
          {t("Text message")}
        </a>
        <button
          type="button"
          className="btn btn-quiet"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(message);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          <span aria-live="polite">{copied ? t("Copied") : t("Copy")}</span>
        </button>
      </div>
      <p className="text-[0.85rem] text-ink-soft">
        {note}{" "}
        {terms ?? t("It can be used once and stops working after 7 days. Opening it doesn't use it up. You can turn it off any time under “Links you've sent”.")}
        <span className="sr-only"> Link: {url}</span>
      </p>
      {onDone && (
        <button type="button" className="justify-self-start text-[0.95rem] underline" onClick={onDone}>
          {t("Done")}
        </button>
      )}
    </div>
  );
}
