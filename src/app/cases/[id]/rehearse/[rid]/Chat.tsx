"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { takeTurnAction, finishAction, branchAction } from "../actions";
import { defangText } from "@/lib/text/defang";
import { HELP_MOVES, HURT_MOVES, MOVE_INFO, isHelp, type Move } from "@/lib/rehearsal/moves";

type Turn = { idx: number; speaker: string; text: string; moves: { move: string; quote: string }[] };

// Minimal typing for the Web Speech API (not in TS's DOM lib everywhere).
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

const noop = () => () => {};
function hasRecognition() {
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function Chat({
  caseId,
  rid,
  name,
  turns,
  mode,
  finished,
  freeTier,
}: {
  caseId: string;
  rid: string;
  name: string;
  turns: Turn[];
  mode: "ai" | "scripted";
  finished: boolean;
  freeTier: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState(mode === "scripted");
  const [picked, setPicked] = useState<Move[]>([]);
  const [pending, start] = useTransition();
  const [listening, setListening] = useState(false);
  const [speak, setSpeak] = useState(false);
  // Browser capabilities: false on the server, real values after hydration.
  const voiceIn = useSyncExternalStore(noop, hasRecognition, () => false);
  const voiceOut = useSyncExternalStore(noop, () => "speechSynthesis" in window, () => false);
  const recRef = useRef<Recognition | null>(null);
  const spokenRef = useRef(turns.length);
  const endRef = useRef<HTMLDivElement>(null);

  // Read new replies aloud when asked to.
  useEffect(() => {
    if (turns.length > spokenRef.current) {
      const last = turns[turns.length - 1];
      if (speak && last?.speaker === "person" && "speechSynthesis" in window) {
        const u = new SpeechSynthesisUtterance(last.text.replace(/\[ends the call\]/i, ""));
        u.lang = navigator.language || "en";
        u.rate = 0.95;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
      }
      spokenRef.current = turns.length;
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [turns, speak]);

  function toggleListen() {
    const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = new Ctor();
    rec.lang = navigator.language || "en";
    rec.interimResults = false;
    rec.continuous = false;
    const before = text;
    rec.onresult = (e) => {
      const said = Array.from(e.results).map((r) => r[0].transcript).join(" ");
      setText((before ? before + " " : "") + said);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => {
      setListening(false);
      setError("The microphone didn't work here. You can type instead.");
    };
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  function send() {
    setError(null);
    const line = text;
    const moves = manual ? picked : undefined;
    // Clear straight away so a line typed while waiting isn't wiped when this finishes.
    setText("");
    setPicked([]);
    start(async () => {
      const r = await takeTurnAction(caseId, rid, line, moves);
      if (!r.ok) {
        setError(r.error);
        setText((cur) => cur || line);
        if (moves) setPicked(moves);
        if (r.needManualTags) setManual(true);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="grid gap-4">
      <ol className="grid gap-3" aria-label="Practice conversation" aria-live="polite">
        {turns.length === 0 && (
          <li className="card p-4 text-ink-soft">
            Start however feels natural. A good opening is a feeling or a question, not a conclusion. For example: &ldquo;I&apos;ve
            been thinking about our call. Can I ask you about it?&rdquo;
          </li>
        )}
        {turns.map((t) =>
          t.speaker === "relative" ? (
            <li key={t.idx} className="ml-6 rounded-2xl rounded-br-sm bg-ink p-3 text-white sm:ml-16">
              <p className="sr-only">You said:</p>
              <p className="whitespace-pre-line">{t.text}</p>
              {t.moves.length > 0 ? (
                <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="What this line did">
                  {t.moves.map((m) => (
                    <li
                      key={m.move}
                      className={`rounded-full px-2 py-0.5 text-[0.8rem] font-semibold ${isHelp(m.move as Move) ? "bg-ok-bg text-ok" : "bg-differ-bg text-differ"}`}
                      title={m.quote ? `“${m.quote}”` : undefined}
                    >
                      {isHelp(m.move as Move) ? "＋ " : "− "}
                      {MOVE_INFO[m.move as Move]?.label ?? m.move}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[0.8rem] text-white/80">No move recognised in this line.</p>
              )}
              <form action={branchAction.bind(null, caseId, rid, t.idx)} className="mt-2">
                <button className="min-h-12 text-[0.85rem] font-semibold text-white underline underline-offset-2">Try again from here</button>
              </form>
            </li>
          ) : (
            <li key={t.idx} className="mr-6 rounded-2xl rounded-bl-sm border border-rule bg-surface p-3 sm:mr-16">
              <p className="text-[0.8rem] font-semibold text-ink-faint">{name} ({mode === "ai" ? "AI rehearsal" : "scripted line"})</p>
              <p className="whitespace-pre-line">{defangText(t.text.replace(/\s*\[ends the call\]\s*/gi, " ").trim())}</p>
            </li>
          ),
        )}
      </ol>
      <div ref={endRef} />

      {!finished && (
        <div className="card grid gap-3 p-4">
          <label className="grid gap-1">
            <span className="font-semibold">What would you say?</span>
            {mode === "ai" && freeTier && (
              <span className="text-[0.95rem] text-ink-soft">Your words go to Google&apos;s free AI. Don&apos;t include real names or private details.</span>
            )}
            <textarea
              className="field min-h-24"
              rows={3}
              maxLength={600}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && text.trim() && !pending) send();
              }}
            />
          </label>

          {manual && (
            <fieldset className="rounded-lg bg-sunk p-3">
              <legend className="font-semibold">Which of these did your line do?</legend>
              <p className="text-[0.9rem] text-ink-soft">
                {mode === "scripted" ? "In practice without AI, you mark your own line." : "The AI couldn't read your line this time, so mark it yourself."} Be
                honest: ticking a box doesn&apos;t make it happen.
              </p>
              {([["Things that help", HELP_MOVES], ["Things that push them away", HURT_MOVES]] as const).map(([title, list]) => (
                <div key={title} className="mt-3">
                  <p className="font-semibold">{title}</p>
                  <div className="mt-1 grid gap-1 sm:grid-cols-2">
                    {list.map((m) => (
                      <label key={m} className="flex min-h-12 items-start gap-2 py-1">
                        <input
                          type="checkbox"
                          className="mt-1 h-5 w-5 shrink-0"
                          checked={picked.includes(m)}
                          onChange={(e) => setPicked(e.target.checked ? [...picked, m] : picked.filter((x) => x !== m))}
                        />
                        <span>
                          <span className="font-semibold">
                            {isHelp(m) ? "＋ " : "− "}
                            {MOVE_INFO[m].label}
                          </span>
                          <span className="block text-[0.85rem] text-ink-soft">{MOVE_INFO[m].describe}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </fieldset>
          )}

          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-accent" disabled={pending || !text.trim()} onClick={send}>
              {pending ? `${name} is thinking…` : "Say it"}
            </button>
            {voiceIn ? (
              <button type="button" className="btn btn-quiet" onClick={toggleListen} aria-pressed={listening}>
                {listening ? "Stop listening" : "Speak instead"}
              </button>
            ) : (
              <span className="text-[0.9rem] text-ink-soft">Speaking isn&apos;t supported in this browser. Typing works everywhere.</span>
            )}
            {voiceOut && (
              <label className="flex min-h-12 items-center gap-2">
                <input type="checkbox" className="h-5 w-5" checked={speak} onChange={(e) => setSpeak(e.target.checked)} />
                Read replies aloud
              </label>
            )}
          </div>
          {turns.length >= 2 && (
            <form action={finishAction.bind(null, caseId, rid)}>
              <button className="btn btn-quiet">Finish and see how it went</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
