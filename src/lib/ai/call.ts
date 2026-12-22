import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { AI_MODEL, aiConfigured, costMicroUsd } from "./config";
import { allowAiCall, capReached, recordSpend } from "./guard";

export type AiFailure = { ok: false; reason: "unavailable" | "cap" | "rate" | "refusal" | "too_long" | "invalid" | "error"; message: string };
export type AiResult<T> = { ok: true; data: T; model: string } | AiFailure;

export const AI_MESSAGES: Record<AiFailure["reason"], string> = {
  unavailable: "The AI isn't available right now. You can carry on and fill this in yourself.",
  cap: "HoldLine has reached today's AI spending limit. Everything else still works, and you can fill this in yourself.",
  rate: "That's a lot of AI requests in a short time. Please wait a few minutes, or carry on without it.",
  refusal: "The AI declined to read this. You can fill it in yourself instead.",
  too_long: "This was too long for the AI to finish. Try a shorter piece of text.",
  invalid: "The AI's answer didn't come back in a form we could check, so we didn't use it. You can fill this in yourself.",
  error: "Something went wrong reaching the AI. You can try again, or fill this in yourself.",
};

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic({ timeout: 90_000, maxRetries: 1 });
  return client;
}

type Content = Anthropic.Beta.BetaContentBlockParam[];

/**
 * The only function that calls Claude. No tools are ever attached: inputs are
 * untrusted. Output is constrained by a zod schema and parsed; callers then
 * apply their own rules on top.
 */
export async function callStructured<S extends z.ZodType>(opts: {
  feature: string;
  userId: string;
  ip: string | null;
  effort: "low" | "medium";
  system: string;
  messages: { role: "user" | "assistant"; content: string | Content }[];
  schema: S;
  maxTokens: number;
}): Promise<AiResult<z.infer<S>>> {
  if (!aiConfigured()) return fail("unavailable");
  if (await capReached()) return fail("cap");
  if (!(await allowAiCall(opts.userId, opts.ip))) return fail("rate");

  let maxTokens = opts.maxTokens;
  for (let attempt = 0; attempt < 2; attempt++) {
    const started = Date.now();
    let outcome = "error";
    try {
      const res = await getClient().beta.messages.parse({
        model: AI_MODEL,
        max_tokens: maxTokens,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: opts.effort, format: betaZodOutputFormat(opts.schema) },
        system: opts.system,
        messages: opts.messages,
      });
      const model = res.model;
      await recordSpend(model, costMicroUsd(model, res.usage.input_tokens, res.usage.output_tokens));
      outcome = res.stop_reason ?? "unknown";
      log(opts.feature, model, started, res.usage.input_tokens, res.usage.output_tokens, outcome);

      if (res.stop_reason === "refusal") return fail("refusal");
      if (res.stop_reason === "max_tokens") {
        maxTokens = Math.min(maxTokens * 2, 32_000);
        if (attempt === 0) continue;
        return fail("too_long");
      }
      if (res.stop_reason === "schema_enforcement_failed") {
        if (attempt === 0) continue;
        return fail("invalid");
      }
      const parsed = opts.schema.safeParse(res.parsed_output);
      if (!parsed.success) {
        if (attempt === 0) continue;
        return fail("invalid");
      }
      return { ok: true, data: parsed.data, model };
    } catch (e) {
      outcome = e instanceof Anthropic.APIError ? `api_${e.status ?? "conn"}` : "exception";
      log(opts.feature, AI_MODEL, started, 0, 0, outcome);
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError || e instanceof Anthropic.NotFoundError) {
        return fail("unavailable");
      }
      if (e instanceof Anthropic.RateLimitError) return fail("rate");
      if (attempt === 0 && (e instanceof Anthropic.InternalServerError || e instanceof Anthropic.APIConnectionError)) continue;
      return fail("error");
    }
  }
  return fail("error");
}

function fail(reason: AiFailure["reason"]): AiFailure {
  return { ok: false, reason, message: AI_MESSAGES[reason] };
}

/** Logs metadata only: never prompts, outputs, or case content. */
function log(feature: string, model: string, started: number, inTok: number, outTok: number, outcome: string) {
  console.info(JSON.stringify({ ai: feature, model, ms: Date.now() - started, in: inTok, out: outTok, outcome }));
}
