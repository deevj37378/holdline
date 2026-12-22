"use server";

import { requireUser } from "@/lib/auth";
import { hit } from "@/lib/ai/guard";
import { clientIp } from "@/lib/request";
import { createSampleCase } from "@/lib/sample/margaret";

/** Each visitor gets their own isolated copy, so nothing they do touches anyone else's. */
export async function createSampleAction(): Promise<{ ok: true; caseId: string } | { ok: false; error: string }> {
  const user = await requireUser();
  const ip = (await clientIp()) ?? "unknown";
  const limit = process.env.NODE_ENV === "production" ? 30 : 2000;
  if (!(await hit("sample_user", user.id, 10)) || !(await hit("sample_ip", ip, limit)))
    return { ok: false, error: "That's a lot of sample cases in a short time. Please wait a few minutes." };
  try {
    return { ok: true, caseId: await createSampleCase({ id: user.id, name: user.name }) };
  } catch {
    console.error(JSON.stringify({ action: "create_sample", failed: true }));
    return { ok: false, error: "The sample case couldn't be made just now. Please try again." };
  }
}
