"use server";

import { unstable_rethrow } from "next/navigation";
import { answerPeopleCheck, joinCircle, submitCheckTogether } from "@/lib/share/repo";
import { getSession } from "@/lib/auth";
import { hit } from "@/lib/ai/guard";
import { clientIp } from "@/lib/request";

/** Public actions behind share links. Each is a POST (button press); opening a link never changes anything. */
async function safe<T>(name: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    const ip = (await clientIp()) ?? "unknown";
    // Higher outside production so local test runs from one IP don't trip it.
    if (!(await hit("share_post", ip, process.env.NODE_ENV === "production" ? 60 : 2000))) return fallback;
    return await fn();
  } catch (e) {
    unstable_rethrow(e);
    console.error(JSON.stringify({ action: name, failed: true }));
    return fallback;
  }
}

export async function answerAction(token: string, answer: string) {
  return safe("people_answer", () => answerPeopleCheck(token, String(answer)), { ok: false as const });
}

export async function checkTogetherAction(token: string, choice: string, answers: { q: string; a: string }[]) {
  if (choice !== "shared" && choice !== "call_only") return { ok: false as const };
  const clean = Array.isArray(answers)
    ? answers.slice(0, 6).map((x) => ({ q: String(x?.q ?? "").slice(0, 200), a: String(x?.a ?? "").slice(0, 2000) }))
    : [];
  return safe("check_together", () => submitCheckTogether(token, choice, choice === "shared" ? clean : []), { ok: false as const });
}

export async function joinAction(token: string, displayName: string) {
  const s = await getSession();
  if (!s) return { ok: false as const, needSignIn: true };
  return safe("join_circle", () => joinCircle(token, s.user, String(displayName ?? "")), { ok: false as const });
}
