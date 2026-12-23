import "server-only";
import type { z } from "zod";
import { aiProvider } from "./config";
import { aiState } from "./availability";
import { allowAiCall, recordSpend } from "./guard";
import type { ContentKind } from "./policy";
import { callClaude } from "./claude";
import { callGemini } from "./gemini";

type FailReason = "unavailable" | "cap" | "private" | "region" | "quota" | "rate" | "refusal" | "too_long" | "invalid" | "error";
export type AiFailure = { ok: false; reason: FailReason; message: string };
export type AiResult<T> = { ok: true; data: T; model: string } | AiFailure;

export const AI_MESSAGES: Record<FailReason, string> = {
  unavailable: "The AI isn't available right now. You can carry on and fill this in yourself.",
  cap: "HoldLine has reached today's AI spending limit. Everything else still works, and you can fill this in yourself.",
  private: "HoldLine's AI only reads made-up examples for now, so your own words weren't sent to it.",
  region: "HoldLine's AI isn't available in your country yet. Everything else still works.",
  quota: "The free AI has reached its limit for now. Please try again in a minute, or carry on without it.",
  rate: "That's a lot of AI requests in a short time. Please wait a few minutes, or carry on without it.",
  refusal: "The AI declined to read this. You can fill it in yourself instead.",
  too_long: "This was too long for the AI to finish. Try a shorter piece of text.",
  invalid: "The AI's answer didn't come back in a form we could check, so we didn't use it. You can fill this in yourself.",
  error: "Something went wrong reaching the AI. You can try again, or fill this in yourself.",
};

export type Part = { type: "text"; text: string } | { type: "image"; mediaType: "image/png" | "image/jpeg" | "image/webp"; base64: string };
export type ProviderRequest = { effort: "low" | "medium"; system: string; parts: Part[]; schema: z.ZodType; maxTokens: number };
export type ProviderReply =
  | { kind: "answered"; stop: "end" | "refusal" | "max_tokens" | "invalid"; output: unknown; model: string; inTok: number; outTok: number; microUsd: number; outcome: string }
  | { kind: "failed"; reason: "unavailable" | "rate" | "quota" | "error"; retry: boolean; model: string; outcome: string };

/**
 * The only way to reach an AI provider. No tools are ever attached: inputs are
 * untrusted. Output is constrained by a zod schema and parsed; callers then
 * apply their own rules on top. `content` must say whether the text is private:
 * private text is stopped here when the provider isn't suitable for it.
 */
export async function callStructured<S extends z.ZodType>(opts: {
  feature: string;
  content: ContentKind;
  userId: string;
  ip: string | null;
  effort: "low" | "medium";
  system: string;
  input: string | Part[];
  schema: S;
  maxTokens: number;
}): Promise<AiResult<z.infer<S>>> {
  const state = await aiState(opts.content);
  if (state !== "ok") return fail(state);
  if (!(await allowAiCall(opts.userId, opts.ip))) return fail("rate");

  const call = aiProvider() === "claude" ? callClaude : callGemini;
  const parts: Part[] = typeof opts.input === "string" ? [{ type: "text", text: opts.input }] : opts.input;
  let maxTokens = opts.maxTokens;
  for (let attempt = 0; attempt < 2; attempt++) {
    const last = attempt === 1;
    const started = Date.now();
    const r = await call({ effort: opts.effort, system: opts.system, parts, schema: opts.schema, maxTokens });
    log(opts.feature, r.model, started, r.kind === "answered" ? r.inTok : 0, r.kind === "answered" ? r.outTok : 0, r.outcome);
    if (r.kind === "failed") {
      if (r.retry && !last) continue;
      return fail(r.reason);
    }
    await recordSpend(r.model, r.microUsd);
    if (r.stop === "refusal") return fail("refusal");
    if (r.stop === "max_tokens") {
      if (last) return fail("too_long");
      maxTokens = Math.min(maxTokens * 2, 32_000);
      continue;
    }
    const parsed = r.stop === "invalid" ? null : opts.schema.safeParse(r.output);
    if (parsed?.success) return { ok: true, data: parsed.data, model: r.model };
  }
  return fail("invalid");
}

function fail(reason: FailReason): AiFailure {
  return { ok: false, reason, message: AI_MESSAGES[reason] };
}

/** Logs metadata only: never prompts, outputs, or case content. */
function log(feature: string, model: string, started: number, inTok: number, outTok: number, outcome: string) {
  console.info(JSON.stringify({ ai: feature, model, ms: Date.now() - started, in: inTok, out: outTok, outcome }));
}
