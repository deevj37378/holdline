import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { NotFoundError } from "@/lib/cases/access";
import { circleView } from "@/lib/circle/repo";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { InviteMaker } from "./InviteMaker";
import { ConfirmButton } from "@/components/ConfirmButton";
import { addNoteAction, addTaskAction, assignTaskAction, mainTalkerAction, noteSharedAction, removeMemberAction, taskStatusAction } from "../circle-actions";

export const metadata: Metadata = { title: "Family helpers", robots: { index: false } };

const KIND_LABEL: Record<string, string> = { call_check: "Phone check", call_bank: "Call the bank", talk: "Conversation", other: "Task" };

export default async function CirclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  if (!s) redirect("/start");
  let v;
  try {
    v = await circleView(id, s.user.id);
  } catch (e) {
    if (e instanceof NotFoundError) notFound();
    throw e;
  }
  const c = v.case;
  const name = (uid: string | null) => v.members.find((m) => m.userId === uid)?.displayName ?? "No one yet";
  const owner = v.access.role === "owner";
  const open = v.tasks.filter((t) => t.status === "open");
  const doneTasks = v.tasks.filter((t) => t.status === "done");

  return (
    <>
      <SiteHeader caseId={c.id} right={<Link href={`/cases/${c.id}`} className="inline-flex min-h-12 items-center font-semibold">Back to the case</Link>} />
      <main id="main" className="mx-auto grid max-w-3xl gap-8 px-4 pb-10 pt-6">
        <div>
          <h1 className="text-[1.9rem] font-bold leading-tight">Family helpers</h1>
          <p className="text-ink-soft">Share the work, and agree who talks to {c.personName}, so it doesn&apos;t feel like everyone at once.</p>
        </div>

        <section aria-labelledby="voice-h" className="card border-2 border-accent bg-accent-bg p-5">
          <h2 id="voice-h" className="text-[1.2rem] font-bold">One voice</h2>
          <p className="mt-1">
            Hearing the same worry from five people can feel like being ganged up on. We suggest one person leads the conversations with {c.personName}, and others help behind the scenes.
          </p>
          <p className="mt-2 font-semibold">Leading the conversations: {c.mainTalkerUserId ? name(c.mainTalkerUserId) : "not agreed yet"}</p>
          <form key={c.mainTalkerUserId ?? "none"} action={mainTalkerAction.bind(null, c.id)} className="mt-3 flex flex-wrap items-end gap-3">
            <label className="grid gap-1">
              <span className="font-semibold">Who should lead?</span>
              <select name="talker" className="field" defaultValue={c.mainTalkerUserId ?? ""}>
                <option value="">Not agreed yet</option>
                {v.members.map((m) => <option key={m.userId} value={m.userId}>{m.displayName}</option>)}
              </select>
            </label>
            <button className="btn btn-primary">Save</button>
          </form>
        </section>

        <section aria-labelledby="members-h">
          <h2 id="members-h" className="text-[1.3rem] font-bold">Who&apos;s helping</h2>
          <ul className="mt-2 grid gap-2">
            {v.members.map((m) => (
              <li key={m.userId} className="card flex flex-wrap items-center justify-between gap-2 p-3">
                <span>
                  <span className="font-semibold">{m.displayName}</span>
                  {m.userId === s.user.id && " (you)"} · <span className="text-ink-soft">{m.role === "owner" ? "Started the case" : "Helper"}</span>
                </span>
                {owner && m.role === "helper" && (
                  <form action={removeMemberAction.bind(null, c.id, m.userId)}>
                    <ConfirmButton confirm={`Remove ${m.displayName}? They'll lose access to the case, and links they made will stop working.`}>Remove</ConfirmButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[0.95rem] text-ink-soft">Helpers can see the whole case and add to it. Only the person who started the case can invite people, remove them, or delete the case.</p>
          {owner && <div className="mt-3"><InviteMaker caseId={c.id} /></div>}
        </section>

        <section aria-labelledby="tasks-h">
          <h2 id="tasks-h" className="text-[1.3rem] font-bold">Tasks</h2>
          {open.length === 0 ? (
            <p className="mt-2 text-ink-soft">No open tasks.</p>
          ) : (
            <ul className="mt-2 grid gap-2">
              {open.map((t) => (
                <li key={t.id} className="card grid gap-2 p-3">
                  <p><span className="font-semibold">{t.title}</span> <span className="text-[0.9rem] text-ink-faint">· {KIND_LABEL[t.kind] ?? "Task"}</span></p>
                  <div className="flex flex-wrap items-end gap-2">
                    <form key={t.assigneeUserId ?? "none"} action={assignTaskAction.bind(null, c.id, t.id)} className="flex flex-wrap items-end gap-2">
                      <label className="grid gap-1">
                        <span className="text-[0.9rem] font-semibold">Who&apos;s doing it</span>
                        <select name="assignee" className="field" defaultValue={t.assigneeUserId ?? ""}>
                          <option value="">No one yet</option>
                          {v.members.map((m) => <option key={m.userId} value={m.userId}>{m.displayName}</option>)}
                        </select>
                      </label>
                      <button className="btn btn-quiet">Change</button>
                    </form>
                    <form action={taskStatusAction.bind(null, c.id, t.id, "done")}>
                      <button className="btn btn-primary">Mark done</button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <form action={addTaskAction.bind(null, c.id)} className="card mt-3 grid gap-3 p-4">
            <label className="grid gap-1">
              <span className="font-semibold">New task</span>
              <input name="title" className="field" required maxLength={200} placeholder="e.g. Find the bank's number on the back of Mum's card" />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1">
                <span className="font-semibold">Kind</span>
                <select name="kind" className="field" defaultValue="other">
                  {Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </label>
              <label className="grid gap-1">
                <span className="font-semibold">Who&apos;s doing it</span>
                <select name="assignee" className="field" defaultValue="">
                  <option value="">No one yet</option>
                  {v.members.map((m) => <option key={m.userId} value={m.userId}>{m.displayName}</option>)}
                </select>
              </label>
            </div>
            <button className="btn btn-primary justify-self-start">Add task</button>
          </form>
          {doneTasks.length > 0 && (
            <details className="mt-3">
              <summary className="cursor-pointer font-semibold">Done ({doneTasks.length})</summary>
              <ul className="mt-2 grid gap-2">
                {doneTasks.map((t) => (
                  <li key={t.id} className="rounded-lg bg-sunk p-3">
                    <p className="font-semibold">{t.title}</p>
                    {t.callRecord && (
                      <p className="text-[0.95rem]">
                        {t.callRecord.caller} called {t.callRecord.number} (found on {t.callRecord.foundWhere}).{" "}
                        {t.callRecord.result === "confirmed" ? "Told it's true." : t.callRecord.result === "denied" ? "Told it's not true." : "No clear answer."}
                      </p>
                    )}
                    <p className="text-[0.9rem] text-ink-faint">Done by {name(t.assigneeUserId)}</p>
                    <form action={taskStatusAction.bind(null, c.id, t.id, "open")}>
                      <button className="mt-1 text-[0.95rem] underline">Reopen</button>
                    </form>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>

        <section aria-labelledby="notes-h">
          <h2 id="notes-h" className="text-[1.3rem] font-bold">Notes</h2>
          <p className="mt-1 text-ink-soft">
            Notes are for the family. Tick &ldquo;{c.personName} may see this&rdquo; only for notes you&apos;d be happy for {c.personName} to read: they appear on the &ldquo;Check it together&rdquo; page.
          </p>
          <form action={addNoteAction.bind(null, c.id)} className="card mt-3 grid gap-3 p-4">
            <label className="grid gap-1">
              <span className="font-semibold">New note</span>
              <textarea name="text" className="field" rows={3} required maxLength={2000} />
            </label>
            <label className="choice justify-self-start">
              <input type="checkbox" name="shared" className="h-5 w-5" />
              {c.personName} may see this
            </label>
            <button className="btn btn-primary justify-self-start">Add note</button>
          </form>
          <ul className="mt-3 grid gap-2">
            {v.notes.map((n) => (
              <li key={n.id} className="card p-3">
                <p className="whitespace-pre-line">{n.text}</p>
                <p className="mt-1 text-[0.9rem] text-ink-faint">
                  {n.authorName} · {n.createdAt.toISOString().slice(0, 10)} · {n.shared ? `${c.personName} may see this` : "Family only"}
                </p>
                {n.authorId === s.user.id && (
                  <form action={noteSharedAction.bind(null, c.id, n.id, !n.shared)}>
                    <button className="mt-1 text-[0.95rem] underline">{n.shared ? "Make it family only" : `Let ${c.personName} see this`}</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
