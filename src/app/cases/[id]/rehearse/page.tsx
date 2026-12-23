import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { NotFoundError } from "@/lib/cases/access";
import { caseContent, defaultPersona, listRehearsals } from "@/lib/rehearsal/repo";
import { DIFFICULTIES, DIFFICULTY_LABEL } from "@/lib/rehearsal/engine";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { startRehearsalAction } from "./actions";
import { aiProvider } from "@/lib/ai/config";
import { aiState } from "@/lib/ai/availability";

export const metadata: Metadata = { title: "Practise the talk", robots: { index: false } };

const DIFF_HINT: Record<(typeof DIFFICULTIES)[number], string> = {
  unsure: "Has doubts and will listen if you don't push.",
  defensive: "Believes the caller and doesn't like being questioned.",
  told_not_to_talk: "Has been warned that family will interfere. The hardest setting.",
};

const OUTCOME_LABEL: Record<string, string> = { continuing: "Not finished", ended_call: "Ended the call", agreed_pause: "Agreed to a pause" };

export default async function RehearsePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  if (!s) redirect("/start");
  let persona, past, content;
  try {
    [persona, past, content] = await Promise.all([defaultPersona(id, s.user.id), listRehearsals(id, s.user.id), caseContent(id, s.user.id)]);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  const state = await aiState(content);
  const aiOk = state === "ok";
  const freeTier = aiOk && aiProvider() === "gemini-free";
  const why = state === "private"
    ? "HoldLine's AI runs on a free service that isn't private enough for a real family's story, so it only plays the person in the sample case."
    : state === "region"
      ? "HoldLine's AI isn't available in your country yet."
      : "The AI isn't available right now.";
  const name = persona.callsThem;

  return (
    <>
      <SiteHeader caseId={id} right={<Link href={`/cases/${id}`} className="inline-flex min-h-12 items-center font-semibold">Back to the case</Link>} />
      <main id="main" className="mx-auto grid max-w-3xl gap-8 px-4 pb-10 pt-6">
        <div>
          <h1 className="text-[1.9rem] font-bold leading-tight">Practise talking to {name}</h1>
          <p className="mt-2">
            {aiOk
              ? `You'll talk to an AI playing ${name}, based on this case.`
              : `${why} You can practise with fixed, written replies instead. They won't always match what you said.`}{" "}
            It&apos;s a rehearsal: the real {name} may react differently. The aim isn&apos;t to win the argument. It&apos;s to keep {name} talking, and to ask for one small thing:
            a pause before the next payment.
          </p>
        </div>

        <form action={startRehearsalAction.bind(null, id)} className="grid gap-6">
          <fieldset>
            <legend className="text-[1.2rem] font-bold">How will {name} react?</legend>
            <div className="mt-2 grid gap-2">
              {DIFFICULTIES.map((d) => (
                <label key={d} className="choice">
                  <input type="radio" name="difficulty" value={d} defaultChecked={d === "defensive"} className="h-5 w-5 shrink-0" />
                  <span>
                    <span className="font-semibold">{DIFFICULTY_LABEL[d]}</span>
                    <span className="block text-[0.95rem] text-ink-soft">{DIFF_HINT[d]}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {freeTier && (
            <p className="card border-2 border-line bg-sunk p-4">
              <span className="font-semibold">Please don&apos;t type anything private.</span> What you say in AI practice goes to Google&apos;s free Gemini
              service. Google may use it to improve its products, and people may read it. Keep to Margaret&apos;s made-up story. AI practice is for
              people aged 18 and over. <Link href="/privacy">More about privacy</Link>
            </p>
          )}

          <details className="card p-4" open>
            <summary className="cursor-pointer font-semibold">What the character knows about {name}{freeTier ? "" : " (you can change it)"}</summary>
            <div className="mt-4 grid gap-4">
              <input type="hidden" name="callsThem" value={name} />
              <label className="grid gap-1">
                <span className="font-semibold">What {name} believes (one per line)</span>
                <textarea name="believes" rows={4} maxLength={1200} className="field" readOnly={freeTier} defaultValue={persona.believes.join("\n")} />
              </label>
              <label className="grid gap-1">
                <span className="font-semibold">What {name} has been told to say or keep quiet (one per line)</span>
                <textarea name="toldToSay" rows={3} maxLength={900} className="field" readOnly={freeTier} defaultValue={persona.toldToSay.join("\n")} />
              </label>
              <label className="grid gap-1">
                <span className="font-semibold">What {name} might be afraid of (one per line)</span>
                <textarea name="fears" rows={3} maxLength={900} className="field" readOnly={freeTier} defaultValue={persona.fears.join("\n")} />
              </label>
            </div>
          </details>

          <fieldset>
            <legend className="text-[1.2rem] font-bold">With or without AI</legend>
            <div className="mt-2 grid gap-2">
              <label className="choice">
                <input type="radio" name="mode" value="ai" defaultChecked={aiOk} disabled={!aiOk} className="h-5 w-5 shrink-0" />
                <span>
                  <span className="font-semibold">AI plays {name}</span>
                  <span className="block text-[0.95rem] text-ink-soft">
                    {aiOk ? "The AI reads your words and replies as " + name + " would." : "Not available for this case right now."}
                  </span>
                </span>
              </label>
              <label className="choice">
                <input type="radio" name="mode" value="scripted" defaultChecked={!aiOk} className="h-5 w-5 shrink-0" />
                <span>
                  <span className="font-semibold">Practise without AI</span>
                  <span className="block text-[0.95rem] text-ink-soft">You mark which kind of line you said; {name}&apos;s replies are fixed, written lines.</span>
                </span>
              </label>
            </div>
          </fieldset>

          <p className="text-[0.95rem] text-ink-soft">Practice conversations are visible to everyone helping on this case.</p>
          <button className="btn btn-accent justify-self-start">Start practising</button>
        </form>

        {past.length > 0 && (
          <section aria-labelledby="past-h">
            <h2 id="past-h" className="text-[1.3rem] font-bold">Earlier practice</h2>
            <ul className="mt-2 grid gap-2">
              {past.map((r) => (
                <li key={r.id}>
                  <Link href={`/cases/${id}/rehearse/${r.id}`} className="card flex min-h-12 flex-wrap items-center justify-between gap-2 p-3 no-underline">
                    <span>
                      {DIFFICULTY_LABEL[r.difficulty as (typeof DIFFICULTIES)[number]]}
                      {r.parentId ? " · tried again" : ""}
                      {r.mode === "scripted" ? " · without AI" : ""}
                    </span>
                    <span className="text-ink-soft">{OUTCOME_LABEL[r.outcome] ?? r.outcome}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
