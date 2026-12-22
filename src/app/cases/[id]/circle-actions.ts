"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { hit } from "@/lib/ai/guard";
import { addNote, addTask, assignTask, recordCall, removeMember, setMainTalker, setNoteShared, setTaskStatus } from "@/lib/circle/repo";

const s = (f: FormData, k: string) => String(f.get(k) ?? "");
const done = (caseId: string) => {
  revalidatePath(`/cases/${caseId}/circle`);
  revalidatePath(`/cases/${caseId}`);
};

export async function addTaskAction(caseId: string, form: FormData) {
  const u = await requireUser();
  if (!(await hit("save", u.id, 60))) return;
  await addTask(caseId, u.id, { title: s(form, "title"), kind: s(form, "kind"), assigneeUserId: s(form, "assignee") || null });
  done(caseId);
}

export async function taskStatusAction(caseId: string, taskId: string, status: "open" | "done") {
  const u = await requireUser();
  await setTaskStatus(caseId, u.id, String(taskId), status === "done" ? "done" : "open");
  done(caseId);
}

export async function assignTaskAction(caseId: string, taskId: string, form: FormData) {
  const u = await requireUser();
  await assignTask(caseId, u.id, String(taskId), s(form, "assignee") || null);
  done(caseId);
}

export async function recordCallAction(caseId: string, claimId: string, form: FormData) {
  const u = await requireUser();
  if (!(await hit("save", u.id, 60))) return { ok: false as const, error: "Please wait a few minutes." };
  const r = await recordCall(caseId, u.id, {
    claimId: String(claimId),
    caller: s(form, "caller"),
    number: s(form, "number"),
    foundWhere: s(form, "foundWhere"),
    whatWasSaid: s(form, "whatWasSaid"),
    result: s(form, "result"),
  });
  done(caseId);
  return r;
}

export async function addNoteAction(caseId: string, form: FormData) {
  const u = await requireUser();
  if (!(await hit("save", u.id, 60))) return;
  await addNote(caseId, u.id, s(form, "text"), s(form, "shared") === "on");
  done(caseId);
}

export async function noteSharedAction(caseId: string, noteId: string, shared: boolean) {
  const u = await requireUser();
  await setNoteShared(caseId, u.id, String(noteId), Boolean(shared));
  done(caseId);
}

export async function mainTalkerAction(caseId: string, form: FormData) {
  const u = await requireUser();
  await setMainTalker(caseId, u.id, s(form, "talker") || null);
  done(caseId);
}

export async function removeMemberAction(caseId: string, memberId: string) {
  const u = await requireUser();
  await removeMember(caseId, u.id, String(memberId));
  done(caseId);
}
