"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser, AuthError } from "@/lib/auth";
import { hit } from "@/lib/ai/guard";
import { clientIp } from "@/lib/request";
import { NotFoundError } from "@/lib/cases/access";
import { branchFrom, finishRehearsal, requestRewrite, startRehearsal, takeTurn, type TurnResponse } from "@/lib/rehearsal/repo";

async function guarded<T>(name: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof NotFoundError || e instanceof AuthError) throw e;
    const code = (e as { cause?: { code?: string }; code?: string })?.cause?.code ?? (e as { code?: string })?.code ?? "unknown";
    console.error(JSON.stringify({ action: name, failed: true, code }));
    throw new Error("Something went wrong and nothing was changed. Please try again.");
  }
}

const lines = (v: FormDataEntryValue | null) =>
  String(v ?? "")
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

class TooManyError extends Error {}
async function limit(scope: string, userId: string, n: number) {
  if (!(await hit(scope, userId, n))) throw new TooManyError("That's a lot in a short time. Please wait a few minutes.");
}

export async function startRehearsalAction(caseId: string, form: FormData) {
  const user = await requireUser();
  await limit("rehearsal_start", user.id, 30);
  const rid = await guarded("start_rehearsal", () =>
    startRehearsal(caseId, user.id, {
      difficulty: String(form.get("difficulty") ?? ""),
      mode: String(form.get("mode") ?? "ai"),
      persona: {
        callsThem: String(form.get("callsThem") ?? ""),
        believes: lines(form.get("believes")),
        toldToSay: lines(form.get("toldToSay")),
        fears: lines(form.get("fears")),
      },
    }),
  );
  redirect(`/cases/${caseId}/rehearse/${rid}`);
}

export async function takeTurnAction(caseId: string, rid: string, text: string, manualMoves?: string[]): Promise<TurnResponse> {
  const user = await requireUser();
  if (!(await hit("rehearsal_turn", user.id, 150))) return { ok: false, error: "That's a lot of practice in a short time. Please take a break and come back in a while." };
  const r = await guarded("rehearsal_turn", async () =>
    takeTurn(caseId, rid, user.id, await clientIp(), {
      text: String(text ?? ""),
      manualMoves: Array.isArray(manualMoves) ? manualMoves.map(String).slice(0, 13) : undefined,
    }),
  );
  revalidatePath(`/cases/${caseId}/rehearse/${rid}`);
  return r;
}

export async function finishAction(caseId: string, rid: string) {
  const user = await requireUser();
  await guarded("finish_rehearsal", () => finishRehearsal(caseId, rid, user.id));
  revalidatePath(`/cases/${caseId}/rehearse/${rid}`);
}

export async function branchAction(caseId: string, rid: string, turnIdx: number) {
  const user = await requireUser();
  await limit("rehearsal_start", user.id, 30);
  const nid = await guarded("branch_rehearsal", () => branchFrom(caseId, rid, Number(turnIdx), user.id));
  redirect(`/cases/${caseId}/rehearse/${nid}`);
}

export async function rewriteAction(caseId: string, rid: string) {
  const user = await requireUser();
  if (!(await hit("rewrite", user.id, 20))) return { ok: false as const, error: "Please wait a few minutes before asking again." };
  const r = await guarded("rewrite_line", async () => requestRewrite(caseId, rid, user.id, await clientIp()));
  revalidatePath(`/cases/${caseId}/rehearse/${rid}`);
  return r;
}
