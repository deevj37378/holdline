"use client";

import { useState, useSyncExternalStore } from "react";
import type { CheckView } from "@/lib/check/present";
import { SB_ADVISORY_URL } from "@/lib/check/google-words";
import { useT } from "@/components/LangProvider";

const noop = () => () => {};

/** Word, shape and colour together: never colour alone. */
const LOOK = {
  stop: { box: "border-danger bg-danger-bg", ink: "text-danger", shape: "octagon", word: "Stop" },
  check_first: { box: "border-differ bg-differ-bg", ink: "text-differ", shape: "triangle", word: "Check first" },
  nothing_found: { box: "border-line bg-surface", ink: "text-ink", shape: "circle", word: "No warning signs found" },
  // Not a verdict: neutral, and never the circle used for no warning signs.
  incomplete: { box: "border-dashed border-line bg-surface", ink: "text-ink", shape: "gap", word: "Not finished" },
} as const;

function Shape({ kind }: { kind: "octagon" | "triangle" | "circle" | "gap" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="h-12 w-12 shrink-0" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinejoin="round">
      {kind === "octagon" && (
        <>
          <path d="M16 4h16l12 12v16L32 44H16L4 32V16z" />
          <path d="M17 17l14 14M31 17L17 31" />
        </>
      )}
      {kind === "triangle" && (
        <>
          <path d="M24 5 45 42H3z" />
          <path d="M24 19v11M24 36v.5" />
        </>
      )}
      {kind === "gap" && (
        <>
          <path d="M24 5a19 19 0 0 1 19 19M43 24a19 19 0 0 1-19 19M24 43A19 19 0 0 1 5 24" />
          <path d="M18 24h.5M24 24h.5M30 24h.5" />
        </>
      )}
      {kind === "circle" && (
        <>
          <circle cx="24" cy="24" r="19" />
          <path d="M16 24h16" />
        </>
      )}
    </svg>
  );
}

const STATUS_WORD = { found: "Found something", nothing: "Nothing found", failed: "Not checked", skipped: "Didn't apply" } as const;

export function ResultView({ view, headingRef, onRetry, retrying }: { view: CheckView; headingRef?: React.Ref<HTMLHeadingElement>; onRetry?: () => void; retrying?: boolean }) {
  const look = LOOK[view.result];
  const t = useT();
  const canSpeak = useSyncExternalStore(noop, () => "speechSynthesis" in window, () => false);
  const [speaking, setSpeaking] = useState(false);
  const [noVoice, setNoVoice] = useState(false);
  const google = view.reasons.some((r) => r.google);

  function speak() {
    const s = window.speechSynthesis;
    if (speaking) {
      s.cancel();
      setSpeaking(false);
      return;
    }
    // Only a voice on this device: some browsers' online voices send the words to their maker.
    const lang = (document.documentElement.lang || "en").slice(0, 2);
    const local = s.getVoices().filter((v) => v.localService);
    const voice = local.find((v) => v.lang.toLowerCase().startsWith(lang)) ?? null;
    if (!voice) {
      setNoVoice(true);
      return;
    }
    const u = new SpeechSynthesisUtterance(view.readAloud);
    u.voice = voice;
    u.rate = 0.9;
    u.lang = voice.lang;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    s.cancel();
    s.speak(u);
    setSpeaking(true);
  }

  return (
    <section aria-labelledby="result-h" className="grid gap-5">
      <div className={`card border-[3px] p-5 ${look.box}`}>
        <div className={`flex flex-wrap items-start gap-4 ${look.ink}`}>
          <Shape kind={look.shape} />
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-[1.1rem] font-bold uppercase tracking-wide">{t(look.word)}</p>
            <h2 id="result-h" ref={headingRef} tabIndex={-1} className="text-[1.75rem] font-bold leading-tight outline-none">
              {view.heading}
            </h2>
          </div>
        </div>
        {view.reasons.length > 0 && (
          <ul className="mt-4 grid gap-4">
            {view.reasons.map((r, i) => (
              <li key={i} className="grid gap-1">
                <p className="font-semibold">{r.text}</p>
                {r.quote && (
                  <blockquote className="border-l-4 border-current/40 pl-3 text-[1.25rem] text-ink-soft">
                    &ldquo;{r.quote}&rdquo;
                  </blockquote>
                )}
                {r.source && (
                  <p className="text-[1rem] text-ink-soft">
                    {r.source.publisher}:{" "}
                    <a href={r.source.url} target="_blank" rel="noopener noreferrer">
                      &ldquo;{r.source.quote}&rdquo;
                    </a>
                  </p>
                )}
                {r.google && (
                  <p className="text-[1rem] text-ink-soft">
                    <a href={r.google.learnMore} target="_blank" rel="noopener noreferrer">
                      {t("Learn more about this kind of site")}
                    </a>
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
        {view.notes.map((n, i) => (
          <p key={i} className="mt-3">
            {n}
          </p>
        ))}
        {view.result === "incomplete" && onRetry && (
          <button type="button" className="btn btn-primary btn-big mt-4" onClick={onRetry} disabled={retrying}>
            {retrying ? t("Checking…") : t("Try again")}
          </button>
        )}
        {view.fromScreenshot && <p className="mt-3 text-ink-soft">{t("We read the words in your picture automatically, so a quote may differ slightly from it.")}</p>}
      </div>

      <div className="card border-2 border-ink p-5">
        <h3 className="text-[1.4rem] font-bold">{view.action.title}</h3>
        <p className="mt-1">{view.action.detail}</p>
      </div>

      {canSpeak && (
        <button type="button" className="btn btn-quiet btn-big justify-self-start" onClick={speak} aria-pressed={speaking}>
          {speaking ? t("Stop reading") : t("Read this aloud")}
        </button>
      )}
      {noVoice && (
        <p role="status" className="text-ink-soft">
          {t("This phone has no built-in voice for reading aloud, and we won't use one that sends the words online. Your phone's own screen reader can read this page.")}
        </p>
      )}

      <details className="fold card p-5" open={view.result === "incomplete" || undefined}>
        <summary className="text-[1.2rem] font-bold">{t("What we checked and couldn't check")}</summary>
        <ul className="mt-3 grid gap-2">
          {view.checks.map((c) => (
            <li key={c.id} className="flex flex-wrap justify-between gap-x-4 [overflow-wrap:anywhere]">
              <span className="min-w-0">{c.label}</span>
              <span className={c.status === "failed" ? "font-semibold text-differ" : "text-ink-soft"}>
                {t(STATUS_WORD[c.status])}
                {c.note ? `: ${c.note}` : ""}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[1rem] text-ink-soft">
          {t("We never open links in what you check. What you checked wasn't saved; if you're signed in, your history keeps only the date, the kind of check and the result. This isn't legal or financial advice, and no check can prove a message is genuine.")}
        </p>
        {google && (
          <p className="mt-2 text-[1rem] text-ink-soft">
            <a href={SB_ADVISORY_URL} target="_blank" rel="noopener noreferrer">
              {t("Advisory provided by Google")}
            </a>
            . {t("Google works to provide the most accurate and up-to-date information about unsafe web resources, but can't guarantee it is comprehensive or error-free.")}
          </p>
        )}
      </details>
    </section>
  );
}
