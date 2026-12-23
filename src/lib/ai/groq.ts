import "server-only";
import { GROQ_MODEL } from "./config";
import { callCompat } from "./openai-compat";
import type { ProviderRequest, ProviderReply } from "./call";

/**
 * Groq's free tier. Private text reaches it only when GROQ_ZDR_CONFIRMED=true
 * (policy.ts). Text only: Groq lists no image model.
 */
export async function callGroq(req: ProviderRequest): Promise<ProviderReply> {
  const target = {
    url: "https://api.groq.com/openai/v1/chat/completions",
    token: process.env.GROQ_API_KEY ?? "",
    model: GROQ_MODEL,
    images: false,
    extra: GROQ_MODEL.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {},
    meter: () => ({ microUsd: 0, neurons: 0 }),
  };
  const first = await callCompat(target, req, { schemaFormat: true });
  if (first.kind === "failed" && first.outcome === "format_rejected") return callCompat(target, req, { schemaFormat: false });
  return first;
}
