import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { NotFoundError } from "@/lib/cases/access";
import { currentState, debrief, getRehearsal } from "@/lib/rehearsal/repo";
import { DIFFICULTY_LABEL, steadiness, INITIAL, type Difficulty } from "@/lib/rehearsal/engine";
import { aiProvider } from "@/lib/ai/config";
import { SWAPS } from "@/lib/rehearsal/scripted";
import { MOVE_INFO, isHelp, type Move } from "@/lib/rehearsal/moves";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { RehearsalLine } from "@/components/RehearsalLine";
import { Chat } from "./Chat";
import { RewriteButton } from "./RewriteButton";
import { branchAction } from "../actions";

export const metadata: Metadata = { title: "Practice", robots: { index: false } };

export default async function RehearsalPage({ params }: { params: Promise<{ id: string; rid: string }> }) {
  const { id, rid } = await params;
  const s = await getSession();
  if (!s) redirect("/start");
  let data;
  try {
    data = await getRehearsal(id, rid, s.user.id);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  const { rehearsal: r, turns } = data;
  const name = r.persona.callsThem;
  const state = currentState(r, turns);
  const finished = r.outcome !== "continuing" || Boolean(r.endedAt);
  const steady = [steadiness(INITIAL[r.difficulty as Difficulty]), ...turns.filter((t) => t.speaker === "person").map((t) => steadiness(t.stateAfter))];
  const d = debrief(r, turns);

  return (
    <>
      <SiteHeader caseId={id} right={<Link href={`/cases/${id}/rehearse`} className="inline-flex min-h-12 items-center font-semibold">All practice</Link>} />
      <main id="main" className="mx-auto grid max-w-3xl gap-6 px-4 pb-10 pt-6">
        <div>
          <p className="eyebrow">
            Practice · {DIFFICULTY_LABEL[r.difficulty as Difficulty]}
            {r.mode === "scripted" ? " · without AI" : ""}
            {r.parentId ? " · tried again" : ""}
          </p>
          <h1 className="text-[1.7rem] font-bold leading-tight">Talking to {name}</h1>
          <p className="mt-1 rounded-lg bg-sunk p-3 text-[0.95rem]">
            {r.mode === "scripted"
              ? `${name}'s replies here are fixed, written lines chosen by how the conversation is going. The real ${name} may react differently.`
              : `This is an AI playing ${name}. It's a rehearsal: the real ${name} may react differently.`}
          </p>
        </div>

        <section aria-labelledby="state-h" className="card p-4">
          <h2 id="state-h" className="sr-only">How the conversation is going</h2>
          <RehearsalLine steadiness={steady} ended={r.outcome === "ended_call"} />
          <p className="mt-2 font-semibold">{feelingWords(state, name)}</p>
          <p className="mt-1 text-[0.85rem] text-ink-faint">
            HoldLine&apos;s own rules decide this, not the AI. It&apos;s a practice guide, not a measure of a real person.{" "}
            <Link href="/method" className="inline-flex min-h-12 items-center">How it works</Link>
          </p>
        </section>

        {r.outcome === "ended_call" && (
          <p role="status" className="card border-2 border-differ bg-differ-bg p-4 font-semibold text-differ">
            {name} ended the call. That happens in real life too. Look at the debrief below, then try again from any line.
          </p>
        )}
        {r.outcome === "agreed_pause" && (
          <p role="status" className="card border-2 border-ok bg-ok-bg p-4 font-semibold text-ok">
            {name} agreed to pause before the next payment. That&apos;s the goal: not a confession, just time to check together.
          </p>
        )}

        <Chat
          caseId={id}
          rid={rid}
          name={name}
          mode={r.mode as "ai" | "scripted"}
          finished={finished}
          freeTier={aiProvider() === "gemini-free"}
          turns={turns.map((t) => ({ idx: t.idx, speaker: t.speaker, text: t.text, moves: t.moves }))}
        />

        {finished && d.lines.length > 0 && (
          <section aria-labelledby="debrief-h" className="grid gap-5">
            <h2 id="debrief-h" className="text-[1.5rem] font-bold">How it went</h2>

            <div>
              <h3 className="text-[1.15rem] font-bold text-ok">Lines that opened the conversation</h3>
              {d.opened.length === 0 ? (
                <p className="text-ink-soft">None yet. Try starting with a question about how {name} is feeling.</p>
              ) : (
                <ul className="mt-2 grid gap-2">
                  {d.opened.map((l) => (
                    <DebriefItem key={l.idx} l={l} />
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="text-[1.15rem] font-bold text-differ">Lines that closed it</h3>
              {d.closed.length === 0 ? (
                <p className="text-ink-soft">None. Nothing you said pushed {name} away.</p>
              ) : (
                <ul className="mt-2 grid gap-2">
                  {d.closed.map((l) => (
                    <DebriefItem key={l.idx} l={l} />
                  ))}
                </ul>
              )}
            </div>

            {d.worst && (
              <div className="card p-4">
                <h3 className="text-[1.15rem] font-bold">One line, rewritten</h3>
                <p className="mt-1">You said: &ldquo;{d.worst.text}&rdquo;</p>
                {r.rewrite && r.rewrite.turnIdx === d.worst.idx ? (
                  <>
                    <p className="mt-2 font-semibold">You could say: &ldquo;{r.rewrite.rewritten}&rdquo;</p>
                    <p className="mt-1 text-ink-soft">{r.rewrite.why}</p>
                  </>
                ) : r.mode === "ai" ? (
                  <RewriteButton caseId={id} rid={rid} />
                ) : (
                  <p className="mt-2 font-semibold">
                    You could say: &ldquo;{SWAPS[d.worst.moves.find((m) => !isHelp(m.move as Move))?.move ?? "accuses"]}&rdquo;
                  </p>
                )}
                <form action={branchAction.bind(null, id, rid, d.worst.idx)} className="mt-3">
                  <button className="btn btn-accent">Try again from this line</button>
                </form>
              </div>
            )}

            <Link href={`/cases/${id}/call-card`} className="btn btn-primary justify-self-start">
              Make a call card for the real conversation
            </Link>
            <p className="text-[0.9rem] text-ink-soft">In practice, a pause comes only when you ask for one after building trust. Winning an argument never earns it.</p>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

/** Words, not scores: this is practice, not a game. */
function feelingWords(s: { trust: number; defensiveness: number; willingness_to_pause: number }, name: string) {
  if (s.defensiveness >= 70) return `${name} feels cornered and is close to ending the call.`;
  if (s.defensiveness >= 50) return `${name} is on guard and defending the caller.`;
  if (s.trust >= 60 && s.willingness_to_pause >= 50) return `${name} feels at ease with you and might agree to a pause if you ask.`;
  if (s.trust >= 60) return `${name} feels at ease with you and is opening up.`;
  if (s.trust >= 45) return `${name} is listening, but still believes the caller.`;
  return `${name} is wary, but still talking.`;
}

function DebriefItem({ l }: { l: { idx: number; text: string; moves: { move: string; quote: string }[]; trustDelta: number; defDelta: number } }) {
  return (
    <li className="rounded-lg bg-sunk p-3">
      <p>&ldquo;{l.text}&rdquo;</p>
      <ul className="mt-1 text-[0.9rem]">
        {l.moves.map((m) => (
          <li key={m.move}>
            {isHelp(m.move as Move) ? "＋ " : "− "}
            <span className="font-semibold">{MOVE_INFO[m.move as Move]?.label}</span>
            {m.quote ? <span className="text-ink-soft">: &ldquo;{m.quote}&rdquo;</span> : null}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[0.85rem] text-ink-faint">
        {l.defDelta > 0 ? "Made her more guarded." : l.trustDelta > 0 ? "Helped her open up." : "Didn't change much."}
      </p>
    </li>
  );
}
