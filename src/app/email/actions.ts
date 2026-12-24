"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { hit } from "@/lib/ai/guard";
import { emailForwardingOn, replaceAddress } from "@/lib/email/inbound";

type Reply = { ok: true } | { ok: false; error: string };

/** A new forwarding address. The old one stops working straight away. */
export async function replaceAddressAction(): Promise<Reply> {
  const s = await getSession().catch(() => null);
  if (!s || !emailForwardingOn()) return { ok: false, error: "Please sign in again first." };
  if (!(await hit("email_replace", s.user.id, 10))) return { ok: false, error: "Please wait a few minutes and try again." };
  await replaceAddress(s.user.id);
  revalidatePath("/email");
  return { ok: true };
}

/** "Did you mean to make this payment?" Only the owner of that result can answer. */
export async function answerMeantAction(id: string, meant: "yes" | "no"): Promise<Reply> {
  const s = await getSession().catch(() => null);
  if (!s) return { ok: false, error: "Please sign in again first." };
  if (meant !== "yes" && meant !== "no") return { ok: false, error: "Please choose Yes or No." };
  await db
    .update(schema.emailCheck)
    .set({ meant })
    .where(and(eq(schema.emailCheck.id, String(id).slice(0, 64)), eq(schema.emailCheck.userId, s.user.id)));
  revalidatePath("/email");
  return { ok: true };
}

/** Removes one result. */
export async function removeEmailCheckAction(id: string): Promise<Reply> {
  const s = await getSession().catch(() => null);
  if (!s) return { ok: false, error: "Please sign in again first." };
  await db.delete(schema.emailCheck).where(and(eq(schema.emailCheck.id, String(id).slice(0, 64)), eq(schema.emailCheck.userId, s.user.id)));
  revalidatePath("/email");
  return { ok: true };
}
