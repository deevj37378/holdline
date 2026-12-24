"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { checkFormAction, checkMessageAction, type CheckReply } from "./actions";
import { CallQuestions } from "./CallQuestions";
import { ResultView } from "./ResultView";
import { AskBox, type AskPerson } from "./AskBox";
import { ReportIt } from "./ReportIt";
import type { CheckView } from "@/lib/check/present";
import { APPLE_COPY } from "@/lib/install-sources";
import { emlForCheck, parseEml } from "@/lib/eml";
import { useT } from "@/components/LangProvider";

const subscribeOnline = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

type Mode = "message" | "call";
const noopSub = () => () => {};

/** The home screen. Nothing typed or attached is saved; it goes to the server once, for this check. */
export function Checker({
  initialText = "",
  initialFiles = [],
  people = [],
  emailOn = false,
}: {
  initialText?: string;
  initialFiles?: File[];
  people?: AskPerson[];
  /** Email forwarding is set up (Resend keys present). */
  emailOn?: boolean;
}) {
  const [mode, setMode] = useState<Mode>("message");
  const [text, setText] = useState(initialText);
  const [files, setFiles] = useState<File[]>(initialFiles);
  // Before the JavaScript loads, the form posts to this action and the page comes back with the answer.
  const [early, formAction] = useActionState(checkFormAction, null);
  const [view, setView] = useState<CheckView | null>(() => (early?.ok ? early.view : null));
  const [alerted, setAlerted] = useState<{ name: string; status: string }[]>(() => (early?.ok ? (early.alerted ?? []) : []));
  const [error, setError] = useState<string | null>(() => (early && !early.ok ? early.error : null));
  const [pending, start] = useTransition();
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const canPaste = useSyncExternalStore(noopSub, () => typeof navigator.clipboard?.readText === "function", () => false);
  const fileRef = useRef<HTMLInputElement>(null);
  const t = useT();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (view) headingRef.current?.focus();
  }, [view]);

  function reset() {
    setView(null);
    setError(null);
    setText("");
    setFiles([]);
    setMode("message");
    if (fileRef.current) fileRef.current.value = "";
  }

  function done(r: CheckReply) {
    if (r.ok) {
      setView(r.view);
      setAlerted(r.alerted ?? []);
    } else setError(r.error);
  }

  /** "Try again" on an unfinished check: the same words and pictures, checked again. */
  function retry() {
    const fd = new FormData();
    fd.set("text", text);
    for (const f of files) fd.append("screenshots", f);
    start(async () => {
      try {
        done(await checkMessageAction(fd));
      } catch {
        setError(navigator.onLine ? "The check didn't finish. Please try again." : "You're offline, so nothing could be checked. Try again when you're connected.");
      }
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!text.trim() && !files.length) return setError("Paste a message or link, or add a screenshot, then press Check.");
    const fd = new FormData();
    fd.set("text", text);
    for (const f of files) fd.append("screenshots", f);
    start(async () => {
      try {
        done(await checkMessageAction(fd));
      } catch {
        setError(navigator.onLine ? "The check didn't finish. Please try again." : "You're offline, so nothing could be checked. Try again when you're connected.");
      }
    });
  }

  if (view)
    return (
      <div className="grid gap-6">
        <ResultView view={view} headingRef={headingRef} onRetry={mode === "call" ? undefined : retry} retrying={pending} />
        {error && (
          <p role="alert" className="font-semibold text-danger">
            {t(error)}
          </p>
        )}
        {alerted.length > 0 && (
          <p role="status" className="card p-4">
            {alerted.map((a) => `${a.name}: ${t(a.status === "sent" ? "told that this said Stop" : a.status === "no_device" ? "couldn't be told (alerts aren't on for them)" : "the alert didn't go through")}`).join(". ")}.
          </p>
        )}
        <AskBox people={people} view={view} text={mode === "call" ? "" : text} kind={mode} />
        {view.result === "stop" && <ReportIt />}
        <button type="button" className="btn btn-quiet btn-big justify-self-start" onClick={reset}>
          {t("Check something else")}
        </button>
      </div>
    );

  if (mode === "call")
    return (
      <CallQuestions
        onCancel={() => setMode("message")}
        onResult={(r) => done(r)}
        error={error && t(error)}
      />
    );

  return (
    <form action={formAction} onSubmit={submit} className="grid gap-5" aria-busy={pending}>
      <div className="grid gap-2">
        <h1 id="check-h" className="text-[1.75rem] font-bold leading-tight">{t("What do you want to check?")}</h1>
        <p id="check-hint" className="text-ink-soft">{t("Before you click, pay or reply: paste the message or link. Nothing is saved.")}</p>
        <textarea
          aria-labelledby="check-h"
          aria-describedby="check-hint"
          name="text"
          className="field min-h-28 text-[1.25rem]"
          rows={3}
          maxLength={10_000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("Paste it here")}
          autoComplete="off"
          spellCheck={false}
        />
      </div>

      <button type="submit" className="btn btn-primary btn-big justify-self-stretch sm:justify-self-start" disabled={pending}>
        {pending ? t("Checking…") : t("Check")}
      </button>
      {pending && <p role="status">{t("Checking… this takes a few seconds.")}</p>}

      <div className="grid gap-2">
        {canPaste && (
          <button
            type="button"
            className="btn btn-quiet btn-big justify-self-start"
            onClick={async () => {
              try {
                const t = await navigator.clipboard.readText();
                if (t) setText(t.slice(0, 10_000));
                else setError("There was nothing copied to paste. Copy the message first.");
              } catch {
                setError("Your phone didn't allow pasting from here. Touch and hold the box above, then tap Paste.");
              }
            }}
          >
            {t("Paste what I copied")}
          </button>
        )}
        <label className="btn btn-quiet btn-big cursor-pointer justify-self-start">
          {files.length ? t("Change pictures") : t("Add a screenshot")}
          <input
            ref={fileRef}
            name="screenshots"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="sr-only"
            onChange={(e) => {
              const fs = Array.from(e.target.files ?? []).slice(0, 3);
              setFiles(fs);
              if ((e.target.files?.length ?? 0) > 3) setError("You can add up to 3 pictures. We kept the first 3.");
            }}
          />
        </label>
        {files.length > 0 && (
          <p className="text-[1.05rem] text-ink-soft">
            {files.length === 1 ? t("1 picture added.") : t("{n} pictures added.", { n: files.length })}{" "}
            <button
              type="button"
              className="btn btn-quiet ml-2"
              onClick={() => {
                setFiles([]);
                if (fileRef.current) fileRef.current.value = "";
              }}
            >
              {t("Remove")}
            </button>
          </p>
        )}
      </div>

      {!online && (
        <p role="status" className="card border-line bg-sunk p-4">
          {t("You're offline. Checking needs the internet. If money is moving right now, call your bank on the number on the back of your card.")}
        </p>
      )}
      {error && (
        <p role="alert" className="card border-danger bg-danger-bg p-4 text-danger">
          {t(error)}
        </p>
      )}

      <section aria-labelledby="situ-h" className="grid gap-3 border-t border-rule pt-5">
        <h2 id="situ-h" className="text-[1.3rem] font-bold">
          {t("Or tell us what's happening")}
        </h2>
        <Link href="/pay" className="btn btn-quiet btn-big justify-self-stretch sm:justify-self-start">
          {t("I'm about to pay someone")}
        </Link>
        <button type="button" className="btn btn-quiet btn-big justify-self-stretch sm:justify-self-start" onClick={() => setMode("call")}>
          {t("Someone called me")}
        </button>
        <Link href="/emergency" className="btn btn-quiet btn-big justify-self-stretch sm:justify-self-start">
          {t("Something has already happened")}
        </Link>
      </section>
      <div className="grid gap-1">
        <details className="text-[1.05rem]">
          <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold">{t("More ways to check")}</summary>
          <div className="mt-2 grid gap-2">
            <p>{t("If you saved an email on a computer as a file, you can choose it here. It's read on this device; nothing is sent until you press Check.")}</p>
            <label className="btn btn-quiet btn-big cursor-pointer justify-self-start">
              {t("Choose a saved email")}
              <input
                type="file"
                accept=".eml,message/rfc822"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  if (f.size > 2_000_000) return setError("That email file is too big. Copy the message text and paste it instead.");
                  // Read on this device: nothing is sent until they press Check.
                  const t = emlForCheck(parseEml(await f.text()));
                  if (!t.trim()) return setError("We couldn't read that email file. Copy the message text and paste it instead.");
                  setError(null);
                  setText(t);
                }}
              />
            </label>
          </div>
        </details>
        <details className="text-[1.05rem]">
          <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold">{t("How do I copy a message on iPhone?")}</summary>
          <div className="mt-2 grid gap-2">
            <p>{t("iPhones can't share messages straight to a website, so copy and paste it instead:")}</p>
            <ol className="grid list-decimal gap-1 pl-6">
              <li>{t("In the message, touch and hold a word, or double-tap and hold the first word, then drag the handles to cover all of it.")}</li>
              <li>{t("Tap the selection, then tap Copy.")}</li>
              <li>{t("Come back here and tap Paste what I copied. Or take a screenshot and add it.")}</li>
            </ol>
            <p className="text-[0.85rem] text-ink-faint">
              {t("Source:")} <a href={APPLE_COPY.url} target="_blank" rel="noopener noreferrer">{APPLE_COPY.title}</a> ({t("checked {date}", { date: APPLE_COPY.checkedOn })})
            </p>
          </div>
        </details>
        {emailOn && (
          <Link href="/email" className="inline-flex min-h-12 items-center font-semibold">
            {t("Forward an email to HoldLine →")}
          </Link>
        )}
        <Link href="/install" className="inline-flex min-h-12 items-center font-semibold">
          {t("Put HoldLine on your phone →")}
        </Link>
        <Link href="/how-it-works" className="inline-flex min-h-12 items-center font-semibold">
          {t("How HoldLine works →")}
        </Link>
      </div>
    </form>
  );
}
