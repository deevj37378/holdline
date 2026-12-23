"use server";

import { cookies } from "next/headers";
import { getSession } from "@/lib/auth";
import { hit } from "@/lib/ai/guard";
import { deleteAccount, signOutEverywhere } from "@/lib/account";

type Reply = { ok: true } | { ok: false; error: string };

async function clearCookies() {
  const jar = await cookies();
  for (const c of jar.getAll()) if (c.name.includes("better-auth")) jar.delete(c.name);
}

export async function signOutEverywhereAction(): Promise<Reply> {
  const s = await getSession().catch(() => null);
  if (!s) return { ok: false, error: "You're already signed out." };
  await signOutEverywhere(s.user.id);
  await clearCookies();
  return { ok: true };
}

/** Deletes everything. They must type DELETE first, so it can't happen by one stray tap. */
export async function deleteAccountAction(confirm: string): Promise<Reply> {
  const s = await getSession().catch(() => null);
  if (!s) return { ok: false, error: "Please sign in again first." };
  if (confirm.trim().toUpperCase() !== "DELETE") return { ok: false, error: "Type DELETE in the box to confirm." };
  if (!(await hit("delete_account", s.user.id, 5))) return { ok: false, error: "Please wait a few minutes and try again." };
  await deleteAccount(s.user.id);
  console.info(JSON.stringify({ account: "deleted" }));
  await clearCookies();
  return { ok: true };
}
