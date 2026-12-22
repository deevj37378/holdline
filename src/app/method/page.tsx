import type { Metadata } from "next";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { HELP_MOVES, HURT_MOVES, MOVE_INFO } from "@/lib/rehearsal/moves";
import { TRANSITIONS, INITIAL, THRESHOLDS, HURT_MULTIPLIER, DIFFICULTY_LABEL, DIFFICULTIES } from "@/lib/rehearsal/engine";
import { BITDEFENDER, MOVE_BASIS, UNREAD_SOURCES } from "@/lib/rehearsal/method";

export const metadata: Metadata = { title: "How the practice works" };

export default function MethodPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto grid max-w-3xl gap-6 px-4 pb-10 pt-8">
        <h1 className="text-[1.9rem] font-bold">How the practice works</h1>
        <p>
          In &ldquo;Practise the talk&rdquo;, the AI does two small jobs: it labels what you said using a fixed list of moves (with your exact
          words), and it writes the other person&apos;s next line. <strong>It never decides how the conversation is going.</strong> HoldLine&apos;s
          own code keeps three numbers (trust, defensiveness and openness to a pause) and changes them using the table below. The AI is then
          told how the person feels and writes a line to fit.
        </p>
        <p className="card border-2 border-accent bg-accent-bg p-4">
          These numbers are our design choices for a practice tool. They are not a validated psychological model, and the real person may
          react differently.
        </p>

        <section>
          <h2 className="text-[1.4rem] font-bold">Where the moves come from</h2>
          <p className="mt-2">
            The list is written from published practitioner advice. This is advice from people who support those targeted by scams and their families, not evidence from trials. The source we read in full is{" "}
            <a href={BITDEFENDER.url} target="_blank" rel="noopener noreferrer">
              {BITDEFENDER.title}
            </a>{" "}
            ({BITDEFENDER.publisher}, {BITDEFENDER.date}; read {BITDEFENDER.checkedOn}). We also intended to use the pages below, but our tools
            couldn&apos;t open them, so nothing here relies on them:
          </p>
          <ul className="mt-2 grid list-disc gap-1 pl-6">
            {UNREAD_SOURCES.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section className="min-w-0">
          <h2 className="text-[1.4rem] font-bold">The moves and the rules</h2>
          <p className="mt-2 text-ink-soft">Each row: trust, defensiveness and openness to a pause, added once per line that uses the move.</p>
          <div className="mt-3 max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label="Move table (scrolls sideways)">
            <table className="w-full min-w-[34rem] border-collapse text-left text-[0.95rem]">
              <thead>
                <tr className="border-b-2 border-ink">
                  <th className="py-2 pr-2">Move</th>
                  <th className="px-2 py-2">Trust</th>
                  <th className="px-2 py-2">Defensive</th>
                  <th className="px-2 py-2">Pause</th>
                  <th className="py-2 pl-2">Basis</th>
                </tr>
              </thead>
              <tbody>
                {[...HELP_MOVES, ...HURT_MOVES].map((m) => {
                  const [t, d, p] = TRANSITIONS[m];
                  const b = MOVE_BASIS[m];
                  return (
                    <tr key={m} className="border-b border-rule align-top">
                      <td className="py-2 pr-2 font-semibold">
                        {MOVE_INFO[m].label}
                        <span className="block font-normal text-ink-soft">e.g. &ldquo;{MOVE_INFO[m].example}&rdquo;</span>
                      </td>
                      <td className="px-2 py-2">{fmt(t)}</td>
                      <td className="px-2 py-2">{fmt(d)}</td>
                      <td className="px-2 py-2">{fmt(p)}</td>
                      <td className="py-2 pl-2">{b.quote ? <>&ldquo;{b.quote}&rdquo;</> : <span className="text-ink-soft">{b.note}</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 className="text-[1.4rem] font-bold">Other rules</h2>
          <ul className="mt-2 grid list-disc gap-1 pl-6">
            <li>
              Starting points:{" "}
              {DIFFICULTIES.map((d) => `${DIFFICULTY_LABEL[d]} (trust ${INITIAL[d].trust}, defensive ${INITIAL[d].defensiveness}, pause ${INITIAL[d].willingness_to_pause})`).join("; ")}.
            </li>
            <li>
              Hurtful moves count {HURT_MULTIPLIER.defensive}× when &ldquo;Defensive&rdquo; and {HURT_MULTIPLIER.told_not_to_talk}× when &ldquo;Told not to talk to family&rdquo;.
            </li>
            <li>Each move counts once per line. A helpful move used three lines running counts half.</li>
            <li>Asking for a pause before trust reaches {THRESHOLDS.earlyPauseTrust} makes the person more defensive.</li>
            <li>
              The person agrees to a pause only if you ask for one, trust is at least {THRESHOLDS.pauseTrust} and openness to a pause is at
              least {THRESHOLDS.pauseWillingness}. Winning an argument never earns one.
            </li>
            <li>The person ends the call when defensiveness reaches {THRESHOLDS.endCallDefensiveness}.</li>
            <li>A labelled move only counts if its quote really appears in what you said.</li>
          </ul>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

const fmt = (n: number) => (n > 0 ? `+${n}` : String(n));
