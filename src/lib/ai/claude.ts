import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { CLAUDE_MODEL, costMicroUsd } from "./config";
import type { ProviderRequest, ProviderReply } from "./call";

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic({ timeout: 90_000, maxRetries: 1 });
  return client;
}

export async function callClaude(req: ProviderRequest): Promise<ProviderReply> {
  try {
    const res = await getClient().beta.messages.parse({
      model: CLAUDE_MODEL,
      max_tokens: req.maxTokens,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: req.effort, format: betaZodOutputFormat(req.schema) },
      system: req.system,
      messages: [
        {
          role: "user",
          content: req.parts.map((p) =>
            p.type === "text"
              ? { type: "text" as const, text: p.text }
              : { type: "image" as const, source: { type: "base64" as const, media_type: p.mediaType, data: p.base64 } },
          ),
        },
      ],
    });
    const { input_tokens: inTok, output_tokens: outTok } = res.usage;
    const stop =
      res.stop_reason === "refusal" ? "refusal" : res.stop_reason === "max_tokens" ? "max_tokens" : res.stop_reason === "schema_enforcement_failed" ? "invalid" : "end";
    return { kind: "answered", stop, output: res.parsed_output, model: res.model, inTok, outTok, microUsd: costMicroUsd(res.model, inTok, outTok), outcome: res.stop_reason ?? "unknown" };
  } catch (e) {
    const outcome = e instanceof Anthropic.APIError ? `api_${e.status ?? "conn"}` : "exception";
    const failed = (reason: "unavailable" | "rate" | "error", retry = false): ProviderReply => ({ kind: "failed", reason, retry, outcome, model: CLAUDE_MODEL });
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError || e instanceof Anthropic.NotFoundError) return failed("unavailable");
    if (e instanceof Anthropic.RateLimitError) return failed("rate");
    return failed("error", e instanceof Anthropic.InternalServerError || e instanceof Anthropic.APIConnectionError);
  }
}
