"use client";

import { useState, useTransition } from "react";
import { readCaseAction, saveCaseAction, type ReadResult } from "../actions";
import type { Draft } from "@/lib/cases/draft";
import { DraftEditor } from "./DraftEditor";
import { EXAMPLE } from "@/lib/sample/example";

type AiState = "ok" | "unavailable" | "cap" | "private" | "region";

export function NewCaseFlow({ aiState, exampleOk, defaultRelativeName }: { aiState: AiState; exampleOk: boolean; defaultRelativeName: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [read, setRead] = useState<Extract<ReadResult, { ok: true }> | null>(null);
  const [relativeName, setRelativeName] = useState(defaultRelativeName);
  const aiOk = aiState === "ok";

  function readExample() {
    start(async () => {
      setError(null);
      const fd = new FormData();
      fd.set("mode", "example");
      const r = await readCaseAction(fd);
      if (!r.ok) return setError(r.error);
      setRelativeName(EXAMPLE.relativeName);
      setRead(r);
    });
  }

  if (read) {
    return (
      <DraftEditor
        initial={read.draft}
        usedAi={read.usedAi}
        aiMessage={read.aiMessage}
        dropped={read.dropped}
        saving={pending}
        error={error}
        onBack={() => setRead(null)}
        onSave={(draft: Draft) =>
          start(async () => {
            setError(null);
            const r = await saveCaseAction(draft, relativeName);
            if (r && !r.ok) setError(r.error);
          })
        }
      />
    );
  }

  return (
    <form
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const fd = new FormData(e.currentTarget);
        fd.set("mode", submitter?.value === "manual" || !aiOk ? "manual" : "ai");
        start(async () => {
          setError(null);
          const r = await readCaseAction(fd);
          if (!r.ok) setError(r.error);
          else setRead(r);
        });
      }}
    >
      <div>
        <h1 className="text-[1.9rem] font-bold leading-tight">What&apos;s happening?</h1>
        <p className="mt-2 text-ink-soft">
          Write it the way you&apos;d tell a friend. Paste any messages they&apos;ve been sent. You&apos;ll check and edit
          everything before it&apos;s saved.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid content-start gap-1">
          <span className="font-semibold">What do you call the person you&apos;re worried about?</span>
          <input name="personName" required maxLength={60} className="field" placeholder="e.g. Mum, or Margaret" autoComplete="off" />
        </label>
        <label className="grid gap-1">
          <span className="font-semibold">Your first name</span>
          <span className="text-[0.95rem] text-ink-soft">So family helping you can see who added what.</span>
          <input
            name="relativeName"
            maxLength={60}
            className="field"
            value={relativeName}
            onChange={(e) => setRelativeName(e.target.value)}
            autoComplete="given-name"
          />
        </label>
      </div>

      <label className="grid gap-1">
        <span className="font-semibold">What&apos;s happening?</span>
        <span className="text-[0.95rem] text-ink-soft">What they&apos;ve told you, what you&apos;ve noticed, any payments.</span>
        <textarea name="notes" rows={7} maxLength={20000} className="field min-h-40" />
      </label>

      <label className="grid gap-1">
        <span className="font-semibold">Messages they were sent (optional)</span>
        <span className="text-[0.95rem] text-ink-soft">Paste texts, emails or chat messages. Links are never opened.</span>
        <textarea name="messages" rows={5} maxLength={20000} className="field min-h-32" />
      </label>

      {aiOk && (
        <label className="grid gap-1">
          <span className="font-semibold">Screenshots (optional)</span>
          <span className="text-[0.95rem] text-ink-soft">Up to 3 images (PNG, JPEG or WebP), 4 MB in total. They&apos;re read once and not stored.</span>
          <input name="screenshots" type="file" accept="image/png,image/jpeg,image/webp" multiple className="field py-3" />
        </label>
      )}

      {aiState !== "ok" && (
        <p className="card border-line bg-sunk p-4" role="status">
          {aiState === "cap"
            ? "HoldLine has reached today's AI spending limit. You can still build the case yourself; nothing else is affected."
            : aiState === "private"
              ? "What you write here is not sent to an AI. HoldLine's AI runs on a free service that isn't private enough for real family stories, so you'll build the case yourself. The checks work the same way."
              : "The AI isn't available right now. You can still build the case yourself; nothing else is affected."}
        </p>
      )}

      {exampleOk && (
        <section className="card grid gap-2 p-4" aria-labelledby="ex-h">
          <h2 id="ex-h" className="text-[1.15rem] font-bold">See the AI read a made-up story</h2>
          <p className="text-ink-soft">It drafts a case from Margaret&apos;s story, using only our example text. Nothing you&apos;ve typed is used.</p>
          <button type="button" className="btn btn-quiet justify-self-start" disabled={pending} onClick={readExample}>
            {pending ? "Reading it…" : "Read the example"}
          </button>
        </section>
      )}

      {error && (
        <p role="alert" className="card border-danger bg-danger-bg p-4 text-danger">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {aiOk && (
          <button className="btn btn-accent" value="ai" disabled={pending}>
            {pending ? "Reading it…" : "Read it and draft the case"}
          </button>
        )}
        <button className={aiOk ? "btn btn-quiet" : "btn btn-accent"} value="manual" disabled={pending}>
          {aiOk ? "I'll fill it in myself" : pending ? "Opening…" : "Continue and fill it in myself"}
        </button>
      </div>
      {pending && aiOk && <p className="text-ink-soft" role="status">This usually takes 20 to 40 seconds.</p>}
    </form>
  );
}
