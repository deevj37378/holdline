"use client";

import { useState } from "react";
import { useT } from "./LangProvider";

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const t = useT();
  label ??= t("Copy");
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  return (
    <button
      type="button"
      className="btn btn-quiet"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState("done");
        } catch {
          setState("failed");
        }
        setTimeout(() => setState("idle"), 2500);
      }}
    >
      <span aria-live="polite">{state === "done" ? t("Copied") : state === "failed" ? t("Couldn't copy. Select the text instead.") : label}</span>
    </button>
  );
}
