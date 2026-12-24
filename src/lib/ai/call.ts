import "server-only";
import type { z } from "zod";
import type { Provider } from "./config";
import { usableProviders } from "./availability";
import { allowAiCall, hit, markNeuronsUsedUp, recordSpend, releaseNeurons, reserveNeurons } from "./guard";
import { CF_TEXT_MODEL, CF_VISION_MODEL, neuronsFor } from "./config";
import type { ContentKind } from "./policy";
import { callClaude } from "./claude";
import { callCloudflare } from "./cloudflare";
import { callGroq } from "./groq";
import { callGemini } from "./gemini";

type FailReason = "unavailable" | "cap" | "private" | "region" | "quota" | "rate" | "refusal" | "too_long" | "invalid" | "error";
export type AiFailure = { ok: false; reason: FailReason; message: string };
export type AiResult<T> = { ok: true; data: T; model: string; provider: Provider } | AiFailure;

export const AI_MESSAGES: Record<FailReason, string> = {
  unavailable: "The AI isn't available right now. You can carry on without it.",
  cap: "HoldLine has used today's free AI allowance. Everything else still works.",
  private: "None of HoldLine's AI services is private enough for your own messages right now, so nothing was sent to one.",
  region: "HoldLine's AI isn't available in your country yet. Everything else still works.",
  quota: "The free AI has reached its limit for now. Please try again later, or carry on without it.",
  rate: "That's a lot of AI requests in a short time. Please wait a few minutes, or carry on without it.",
  refusal: "The AI declined to read this. You can carry on without it.",
  too_long: "This was too long for the AI to finish. Try a shorter piece of text.",
  invalid: "The AI's answer didn't come back in a form we could check, so we didn't use it.",
  error: "Something went wrong reaching the AI. You can try again, or carry on without it.",
};

export type Part = { type: "text"; text: string } | { type: "image"; mediaType: "image/png" | "image/jpeg" | "image/webp"; base64: string };
export type ProviderRequest = { effort: "low" | "medium"; system: string; parts: Part[]; schema: z.ZodType; maxTokens: number };
export type ProviderReply =
  | {
      kind: "answered";
      stop: "end" | "refusal" | "max_tokens" | "invalid";
      output: unknown;
      model: string;
      inTok: number;
      outTok: number;
      microUsd: number;
      neurons?: number;
      outcome: string;
    }
  | { kind: "failed"; reason: "unavailable" | "rate" | "quota" | "error"; retry: boolean; model: string; outcome: string };

const CALLERS: Record<Provider, (r: ProviderRequest) => Promise<ProviderReply>> = {
  claude: callClaude,
  cloudflare: callCloudflare,
  groq: callGroq,
  "gemini-free": callGemini,
};

/**
 * The only way to reach an AI provider. No tools are ever attached: inputs are
 * untrusted. Output is checked against a zod schema; callers then apply their
 * own rules on top. `content` says whether the text is private: private text is
 * only ever offered to providers policy.ts allows. Each provider gets one retry;
 * if it can't answer, the next one is tried.
 */
export async function callStructured<S extends z.ZodType>(opts: {
  feature: string;
  content: ContentKind;
  userId: string | null;
  /** Signed in to a full account (not a guest): may use the reserved part of the free allowance. */
  signedIn?: boolean;
  ip: string | null;
  effort: "low" | "medium";
  system: string;
  input: string | Part[];
  schema: S;
  maxTokens: number;
}): Promise<AiResult<z.infer<S>>> {
  const { state, providers } = await usableProviders(opts.content, Boolean(opts.signedIn));
  if (state !== "ok") return fail(state);
  if (!(await allowAiCall(opts.userId, opts.ip))) return fail("rate");
  // Visitors and guests share one hourly ceiling, so nobody can use up the free allowance for everyone.
  if (!opts.signedIn && !(await hit("ai_guest_global", "all", GUEST_AI_PER_HOUR))) return fail("rate");

  const parts: Part[] = typeof opts.input === "string" ? [{ type: "text", text: opts.input }] : opts.input;
  let worst: FailReason = "unavailable";
  for (const provider of providers) {
    // Workers AI: hold an estimate of the cost while the call runs.
    const est = provider === "cloudflare" ? estimateNeurons(parts, opts.maxTokens) : 0;
    if (est) await reserveNeurons(est);
    const r = await tryProvider(provider, parts, opts).finally(() => (est ? releaseNeurons(est) : undefined));
    if (r.ok) return r;
    if (provider === "cloudflare" && r.reason === "quota") await markNeuronsUsedUp().catch(() => {});
    worst = r.reason;
    if (r.reason === "refusal" || r.reason === "too_long") return r; // Another model wouldn't help.
  }
  return fail(worst);
}

async function tryProvider<S extends z.ZodType>(
  provider: Provider,
  parts: Part[],
  opts: { feature: string; effort: "low" | "medium"; system: string; schema: S; maxTokens: number },
): Promise<AiResult<z.infer<S>>> {
  const call = CALLERS[provider];
  let maxTokens = opts.maxTokens;
  for (let attempt = 0; attempt < 2; attempt++) {
    const last = attempt === 1;
    const started = Date.now();
    const r = await call({ effort: opts.effort, system: opts.system, parts, schema: opts.schema, maxTokens });
    log(opts.feature, provider, r.model, started, r.kind === "answered" ? r.inTok : 0, r.kind === "answered" ? r.outTok : 0, r.outcome);
    if (r.kind === "failed") {
      if (r.retry && !last) continue;
      return fail(r.reason);
    }
    await recordSpend(r.model, r.microUsd, r.neurons ?? 0);
    if (r.stop === "refusal") return fail("refusal");
    if (r.stop === "max_tokens") {
      if (last) return fail("too_long");
      maxTokens = Math.min(maxTokens * 2, 32_000);
      continue;
    }
    const parsed = r.stop === "invalid" ? null : opts.schema.safeParse(r.output);
    if (parsed?.success) return { ok: true, data: parsed.data, model: r.model, provider };
  }
  return fail("invalid");
}

const GUEST_AI_PER_HOUR = Number(process.env.AI_GUEST_CALLS_PER_HOUR ?? (process.env.NODE_ENV === "production" ? 300 : 100_000));

function estimateNeurons(parts: Part[], maxTokens: number): number {
  const images = parts.filter((p) => p.type === "image").length;
  const chars = parts.reduce((n, p) => n + (p.type === "text" ? p.text.length : 0), 0);
  return neuronsFor(images ? CF_VISION_MODEL : CF_TEXT_MODEL, Math.ceil(chars / 3) + 600 + images * 1500, maxTokens);
}

function fail(reason: FailReason): AiFailure {
  return { ok: false, reason, message: AI_MESSAGES[reason] };
}

/** Logs metadata only: never prompts, outputs, or message content. */
function log(feature: string, provider: Provider, model: string, started: number, inTok: number, outTok: number, outcome: string) {
  console.info(JSON.stringify({ ai: feature, provider, model, ms: Date.now() - started, in: inTok, out: outTok, outcome }));
}
