import "server-only";

/**
 * Every AI provider HoldLine can use. Which ones may read a person's real
 * messages is decided in policy.ts, not here.
 *  - claude: used first when its key is set (paid; daily spend cap below).
 *  - cloudflare: Workers AI. Standard requests aren't kept after processing and aren't used for training.
 *  - groq: only for private text once GROQ_ZDR_CONFIRMED=true (Zero Data Retention turned on in its console).
 *  - gemini-free: made-up evaluation text only. Never private text.
 */
export type Provider = "claude" | "cloudflare" | "groq" | "gemini-free";

/** The order providers are tried in. Only configured ones are returned. */
export function configuredProviders(): Provider[] {
  const out: Provider[] = [];
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) out.push("claude");
  if (process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN) out.push("cloudflare");
  if (process.env.GROQ_API_KEY) out.push("groq");
  if (process.env.GEMINI_API_KEY) out.push("gemini-free");
  return out;
}

export const CLAUDE_MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
/** Tried in order: each model has its own free allowance, so the second covers for the first. */
export const GEMINI_MODELS = (process.env.GEMINI_MODELS || "gemini-3.5-flash-lite,gemini-3.1-flash-lite").split(",").map((m) => m.trim()).filter(Boolean);
/** Gemma 4 reads images; it is also the default for text until the comparison with gpt-oss-120b is run. */
export const CF_TEXT_MODEL = process.env.CF_TEXT_MODEL || "@cf/google/gemma-4-26b-a4b-it";
export const CF_VISION_MODEL = process.env.CF_VISION_MODEL || "@cf/google/gemma-4-26b-a4b-it";
export const GROQ_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

export const DAILY_CAP_USD = Number(process.env.AI_DAILY_CAP_USD ?? 15);
export const USER_CALLS_PER_HOUR = Number(process.env.AI_USER_CALLS_PER_HOUR ?? 60);
export const IP_CALLS_PER_HOUR = Number(process.env.AI_IP_CALLS_PER_HOUR ?? 120);

/**
 * Workers AI free allowance, shared by everyone: 10,000 neurons a day (pricing page, read 23 Dec 2026).
 * About 20% is kept back for people who are signed in to a full account.
 */
export const CF_DAILY_NEURONS = Number(process.env.CF_DAILY_NEURONS ?? 10_000);
export const CF_PUBLIC_SHARE = 0.8;

/** Neurons per million tokens [input, output], from Cloudflare's pricing page (read 23 Dec 2026). Unknown models priced high. */
const NEURONS: Record<string, [number, number]> = {
  "@cf/google/gemma-4-26b-a4b-it": [9091, 27273],
  "@cf/openai/gpt-oss-120b": [31818, 68182],
};

export function neuronsFor(model: string, inputTokens: number, outputTokens: number): number {
  const [pin, pout] = NEURONS[model] ?? [50_000, 100_000];
  return Math.ceil((inputTokens * pin + outputTokens * pout) / 1_000_000);
}

/** USD per million tokens [input, output]. Unknown models are priced high so the cap stays conservative. */
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-opus-5": [5, 25],
  "claude-opus-4-8": [5, 25],
  "claude-sonnet-5-5": [2, 10],
  "claude-sonnet-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};

export function costMicroUsd(model: string, inputTokens: number, outputTokens: number): number {
  const [pin, pout] = PRICES[model] ?? [10, 50];
  return Math.ceil(inputTokens * pin + outputTokens * pout); // tokens * $/M = micro-dollars
}
