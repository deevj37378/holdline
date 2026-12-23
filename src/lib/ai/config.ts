import "server-only";

/**
 * Claude is used when a key for it exists. Otherwise Gemini's free tier, which
 * comes with limits we enforce in code (see policy.ts): Google may use what is
 * sent to improve its products and people may read it, so only made-up text goes there.
 */
export type Provider = "claude" | "gemini-free";

export function aiProvider(): Provider | null {
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return "claude";
  if (process.env.GEMINI_API_KEY) return "gemini-free";
  return null;
}

export const CLAUDE_MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
/** Tried in order: each model has its own free allowance, so the second covers for the first. */
export const GEMINI_MODELS = (process.env.GEMINI_MODELS || "gemini-3.5-flash-lite,gemini-3.1-flash-lite").split(",").map((m) => m.trim()).filter(Boolean);

export function aiModel(): string {
  return aiProvider() === "gemini-free" ? GEMINI_MODELS[0] : CLAUDE_MODEL;
}

export const DAILY_CAP_USD = Number(process.env.AI_DAILY_CAP_USD ?? 15);
export const USER_CALLS_PER_HOUR = Number(process.env.AI_USER_CALLS_PER_HOUR ?? 60);
export const IP_CALLS_PER_HOUR = Number(process.env.AI_IP_CALLS_PER_HOUR ?? 120);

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
