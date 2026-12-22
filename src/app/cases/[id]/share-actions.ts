"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { requireUser, AuthError } from "@/lib/auth";
import { NotFoundError } from "@/lib/cases/access";
import { createLink, revokeLink } from "@/lib/share/repo";
import { addAccount, addFact } from "@/lib/story/repo";
import { hit } from "@/lib/ai/guard";
import { clientIp, siteOrigin } from "@/lib/request";

type LinkResult = { ok: true; url: string; message: string } | { ok: false; error: string };

async function guarded<T>(name: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof NotFoundError || e instanceof AuthError) throw e;
    console.error(JSON.stringify({ action: name, failed: true }));
    throw new Error("Something went wrong and nothing was changed. Please try again.");
  }
}

async function make(caseId: string, input: Parameters<typeof createLink>[2], message: (url: string) => string): Promise<LinkResult> {
  const user = await requireUser();
  if (!(await hit("link_create", user.id, 30))) return { ok: false, error: "That's a lot of links in a short time. Please wait a few minutes." };
  const { token } = await guarded("create_link", () => createLink(caseId, user.id, input));
  const url = `${await siteOrigin()}/s/${token}`;
  revalidatePath(`/cases/${caseId}`);
  return { ok: true, url, message: message(url) };
}

export async function createPeopleCheckAction(caseId: string, claimId: string, recipientName: string, question: string): Promise<LinkResult> {
  const q = String(question ?? "").trim();
  if (q.length < 5) return { ok: false, error: "Please write the question you'd like to ask." };
  return make(caseId, { purpose: "people_check", recipientName: String(recipientName ?? ""), question: q, claimId: String(claimId ?? "") || undefined }, (url) => `Hi ${recipientName}, could you answer one quick question for me? ${url}`);
}

export async function createTogetherAction(caseId: string, recipientName: string): Promise<LinkResult> {
  return make(caseId, { purpose: "check_together", recipientName: String(recipientName ?? "") }, (url) => `Can we look at this payment together? You decide what to share. ${url}`);
}

export async function createInviteAction(caseId: string, recipientName: string): Promise<LinkResult> {
  return make(caseId, { purpose: "circle_invite", recipientName: String(recipientName ?? "") }, (url) => `I'd like your help with something for the family. This link lets you join: ${url}`);
}

export async function revokeLinkAction(caseId: string, linkId: string) {
  const user = await requireUser();
  await guarded("revoke_link", () => revokeLink(caseId, String(linkId), user.id));
  revalidatePath(`/cases/${caseId}`);
}

export async function addAccountAction(caseId: string, form: FormData) {
  const user = await requireUser();
  if (!(await hit("save", user.id, 30))) return { ok: false as const, error: "Please wait a few minutes." };
  const s = (k: string, n: number) => String(form.get(k) ?? "").replace(/\u0000/g, "").trim().slice(0, n);
  const text = s("text", 20_000);
  if (!text) return { ok: false as const, error: "Please write what was said." };
  const r = await guarded("add_account", async () =>
    addAccount(caseId, user.id, { kind: s("kind", 20) === "message" ? "message" : "told_to_family", givenBy: s("givenBy", 80) || "Someone", givenTo: s("givenTo", 80) || null, occurredOn: s("occurredOn", 60) || null, text }, { ip: await clientIp() }),
  );
  revalidatePath(`/cases/${caseId}`);
  return { ok: true as const, aiMessage: r.aiMessage };
}

export async function addFactAction(caseId: string, form: FormData) {
  const user = await requireUser();
  const s = (k: string, n: number) => String(form.get(k) ?? "").replace(/\u0000/g, "").trim().slice(0, n);
  const r = await guarded("add_fact", () => addFact(caseId, user.id, { accountId: s("accountId", 64), field: s("field", 30), value: s("value", 200), quote: s("quote", 500) }));
  revalidatePath(`/cases/${caseId}`);
  return r;
}
