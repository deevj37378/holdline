import "server-only";

export const AI_MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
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

export function aiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}
