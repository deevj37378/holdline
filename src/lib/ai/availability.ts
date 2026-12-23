import "server-only";
import { headers } from "next/headers";
import { configuredProviders, type Provider } from "./config";
import { capReached, neuronsLeft } from "./guard";
import { policyBlock, type ContentKind, type PolicyBlock } from "./policy";

export type AiState = "ok" | "unavailable" | "cap" | PolicyBlock;

async function requestCountry(): Promise<string | null> {
  try {
    return (await headers()).get("x-vercel-ip-country");
  } catch {
    return null; // Outside a request (evaluation runner). On the live site, unknown means not allowed.
  }
}

/**
 * The one place that decides which providers may be used for this text, for this visitor, right now.
 * Order: Claude (if its key is set and today's spend cap isn't reached), Workers AI (while
 * the shared free allowance lasts), Groq (private text only with Zero Data Retention confirmed).
 */
export async function usableProviders(content: ContentKind, signedIn: boolean): Promise<{ state: AiState; providers: Provider[] }> {
  const configured = configuredProviders();
  if (!configured.length) return { state: "unavailable", providers: [] };
  const country = await requestCountry();
  const live = Boolean(process.env.VERCEL);
  const blocks = configured.map((p) => policyBlock(p, content, country, live));
  const allowed = configured.filter((_, i) => !blocks[i]);
  if (!allowed.length) return { state: blocks.includes("private") ? "private" : "region", providers: [] };

  const providers: Provider[] = [];
  for (const p of allowed) {
    if (p === "claude" && (await capReached())) continue;
    if (p === "cloudflare" && !(await neuronsLeft(signedIn))) continue;
    providers.push(p);
  }
  return { state: providers.length ? "ok" : "cap", providers };
}

export async function aiState(content: ContentKind, signedIn = false): Promise<AiState> {
  return (await usableProviders(content, signedIn)).state;
}
