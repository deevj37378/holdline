"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { clientIp } from "@/lib/request";
import { checkScreenshots } from "@/lib/uploads";
import { extractCase } from "@/lib/ai/extract";
import { extractionToDraft, validateDraft, type Draft } from "@/lib/cases/draft";
import { addEvent, createCaseFromDraft, deleteCase, recheckClaim, updateFacts } from "@/lib/cases/repo";
import { detectInjection } from "@/lib/text/injection";
import { EXAMPLE } from "@/lib/sample/example";
import { hit } from "@/lib/ai/guard";
import { NotFoundError } from "@/lib/cases/access";
import { AuthError } from "@/lib/auth";

/**
 * Database errors can carry query parameters (case text) in their message.
 * Never let them reach the logs or the browser: log a code, throw a plain message.
 */
async function guarded<T>(name: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    unstable_rethrow(e); // redirect() and notFound() use throws
    if (e instanceof NotFoundError || e instanceof AuthError) throw e;
    const code = (e as { code?: string; cause?: { code?: string } })?.cause?.code ?? (e as { code?: string })?.code ?? "unknown";
    console.error(JSON.stringify({ action: name, failed: true, code }));
    throw new Error("Something went wrong and nothing was changed. Please try again.");
  }
}

class LimitError extends Error {}

const str = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").replace(/\u0000/g, "").slice(0, max);

export type ReadResult =
  | { ok: true; draft: Draft; dropped: { claims: number; paymentQuotes: number }; usedAi: boolean; aiMessage?: string }
  | { ok: false; error: string };

/** Step 1: read what the relative gave us. AI drafts; if it's unavailable, an empty draft for manual entry. */
export async function readCaseAction(form: FormData): Promise<ReadResult> {
  const user = await requireUser();
  // "example": the AI reads our own made-up story. Anything typed or attached is ignored, so it can't be sent.
  const example = form.get("mode") === "example";
  const personName = example ? EXAMPLE.personName : str(form, "personName", 60).trim();
  const relativeName = example ? EXAMPLE.relativeName : str(form, "relativeName", 60).trim() || "Me";
  const notes = example ? EXAMPLE.notes : str(form, "notes", 20_000);
  const messages = example ? EXAMPLE.messages : str(form, "messages", 20_000);
  const useAi = form.get("mode") !== "manual";
  if (!personName) return { ok: false, error: "Please tell us what to call the person you're worried about." };
  const files = (example ? [] : form.getAll("screenshots")).filter((x): x is File => x instanceof File);
  if (!notes.trim() && !messages.trim() && files.every((f) => f.size === 0))
    return { ok: false, error: "Please write a few words about what's happening, paste a message, or add a screenshot." };

  const shots = await checkScreenshots(files);
  if (!shots.ok) return { ok: false, error: shots.error };

  const base = { personName, notes, messages, notesBy: relativeName, messagesBy: "The sender", hadImages: shots.images.length > 0 };
  const emptyDraft: Draft = extractionToDraft(
    { screenshotText: "", people: [], organisations: [], payments: [], claims: [], gaps: [], instructionsAimedAtAI: [] },
    { ...base, hadImages: false },
  );
  emptyDraft.people = [{ name: personName, role: "person_at_risk", description: null }];
  emptyDraft.warnings = detectInjection(notes + "\n" + messages).map((f) => `The text ${f}. Genuine messages don't talk to AI tools.`);

  if (!useAi) return { ok: true, draft: emptyDraft, dropped: { claims: 0, paymentQuotes: 0 }, usedAi: false };

  const r = await extractCase({ userId: user.id, ip: await clientIp(), content: example ? "fictional" : "private", personName, notes, messages, images: shots.ok ? shots.images : [] });
  // Images are dropped here: they were only ever in memory for this request.
  if (!r.ok) {
    const note = shots.images.length ? " The screenshots couldn't be read without it, so please type out the important words." : "";
    return { ok: true, draft: emptyDraft, dropped: { claims: 0, paymentQuotes: 0 }, usedAi: false, aiMessage: r.message + note };
  }
  const v = validateDraft(extractionToDraft(r.data, base), r.data.instructionsAimedAtAI);
  if (!v.draft.people.some((p) => p.role === "person_at_risk")) v.draft.people.unshift({ name: personName, role: "person_at_risk", description: null });
  return { ok: true, draft: v.draft, dropped: v.dropped, usedAi: true };
}

/** Step 2: save the reviewed draft. Every rule is re-applied on the server. */
export async function saveCaseAction(draft: Draft, relativeName: string): Promise<{ ok: false; error: string } | void> {
  const user = await requireUser();
  if (!(await hit("save", user.id, 30))) return { ok: false, error: "That's a lot of saves in a short time. Please wait a few minutes." };
  const r = await guarded("save_case", () =>
    createCaseFromDraft({ id: user.id, name: user.name }, draft, { relativeName: String(relativeName).slice(0, 60) }),
  );
  if (!r.ok) return r;
  redirect(`/cases/${r.caseId}`);
}

export async function addEventAction(caseId: string, form: FormData) {
  const user = await requireUser();
  await guarded("add_event", () => addEvent(caseId, user.id, { text: str(form, "text", 1000), occurredOn: str(form, "occurredOn", 60) || null }));
  revalidatePath(`/cases/${caseId}`);
}

export async function updateFactsAction(caseId: string, form: FormData) {
  const user = await requireUser();
  const bank = str(form, "bankContacted", 10);
  const money = str(form, "moneyStatus", 10);
  await guarded("update_facts", () => updateFacts(caseId, user.id, {
    bankContacted: bank === "yes" || bank === "no" || bank === "unknown" ? bank : undefined,
    moneyStatus: money === "sent" || money === "planned" || money === "none" || money === "unknown" ? money : undefined,
    dangerToLife: form.has("dangerToLife") ? form.get("dangerToLife") === "on" : undefined,
    moneyMovingNow: form.has("moneyMovingNow") ? form.get("moneyMovingNow") === "on" : undefined,
    talkHad: form.has("talkHad") ? form.get("talkHad") === "yes" : undefined,
  }));
  revalidatePath(`/cases/${caseId}`);
}

export async function recheckClaimAction(caseId: string, claimId: string) {
  const user = await requireUser();
  if (!(await hit("recheck", user.id, 60))) throw new LimitError("Please wait a few minutes before checking again.");
  await guarded("recheck", () => recheckClaim(caseId, claimId, user.id));
  revalidatePath(`/cases/${caseId}`);
}

export async function deleteCaseAction(caseId: string, form: FormData) {
  const user = await requireUser();
  if (form.get("confirm") !== "delete") return;
  await guarded("delete_case", () => deleteCase(caseId, user.id));
  redirect("/cases");
}
