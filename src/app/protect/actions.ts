"use server";

import { getSession } from "@/lib/auth";
import { hit } from "@/lib/ai/guard";
import { parseProtect } from "@/lib/protect/jobs";
import { saveProtect } from "@/lib/protect/repo";

type Reply = { ok: true } | { ok: false; error: string };

/** Saves "Protect me" progress to the account. Signed-out people keep it on the device only. */
export async function saveProtectAction(input: { progress: unknown; shared?: unknown; checkIn?: unknown }): Promise<Reply> {
  const s = await getSession().catch(() => null);
  if (!s) return { ok: false, error: "Not signed in. Your progress is still saved on this phone." };
  if (!(await hit("protect_save", s.user.id, process.env.NODE_ENV === "production" ? 120 : 5000))) return { ok: false, error: "That's a lot in a short time. Please wait a minute." };
  const progress = parseProtect(input.progress);
  if (!progress) return { ok: false, error: "That didn't save. Please try again." };
  await saveProtect(s.user.id, progress, {
    shared: typeof input.shared === "boolean" ? input.shared : undefined,
    checkIn: typeof input.checkIn === "boolean" ? input.checkIn : undefined,
  });
  return { ok: true };
}
