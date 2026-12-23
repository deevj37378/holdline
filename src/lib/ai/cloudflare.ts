import "server-only";
import { CF_TEXT_MODEL, CF_VISION_MODEL, neuronsFor } from "./config";
import { callCompat } from "./openai-compat";
import type { ProviderRequest, ProviderReply } from "./call";

/**
 * Cloudflare Workers AI through its OpenAI-compatible endpoint.
 * Data terms (read 23 Dec 2026): standard requests aren't retained after processing
 * and aren't used for training. https://developers.cloudflare.com/workers-ai/platform/data-usage/
 * The free allowance is counted in neurons; call.ts records them per day.
 */
export async function callCloudflare(req: ProviderRequest): Promise<ProviderReply> {
  const hasImage = req.parts.some((p) => p.type === "image");
  const model = hasImage ? process.env.CF_VISION_MODEL || CF_VISION_MODEL : process.env.CF_TEXT_MODEL || CF_TEXT_MODEL;
  const target = {
    url: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(process.env.CLOUDFLARE_ACCOUNT_ID ?? "")}/ai/v1/chat/completions`,
    token: process.env.CLOUDFLARE_API_TOKEN ?? "",
    model,
    images: model.includes("gemma"),
    // Gemma thinks by default, which spends neurons on text we never read.
    extra: model.includes("gemma") ? { chat_template_kwargs: { enable_thinking: false } } : { reasoning_effort: "low" },
    meter: (i: number, o: number) => ({ microUsd: 0, neurons: neuronsFor(model, i, o) }),
  };
  const first = await callCompat(target, req, { schemaFormat: true });
  // Some models reject response_format: ask in words only, and let zod check it.
  if (first.kind === "failed" && first.outcome === "format_rejected") return callCompat(target, req, { schemaFormat: false });
  return first;
}
