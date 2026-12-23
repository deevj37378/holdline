import "server-only";
import { headers } from "next/headers";
import { aiProvider } from "./config";
import { capReached } from "./guard";
import { policyBlock, type ContentKind, type PolicyBlock } from "./policy";

export type AiState = "ok" | "unavailable" | "cap" | PolicyBlock;

async function requestCountry(): Promise<string | null> {
  try {
    return (await headers()).get("x-vercel-ip-country");
  } catch {
    return null; // Outside a request (evaluation runner). On the live site, unknown means not allowed.
  }
}

/** The one place that decides whether the AI may be used for this kind of text, for this visitor. */
export async function aiState(content: ContentKind): Promise<AiState> {
  const provider = aiProvider();
  if (!provider) return "unavailable";
  const blocked = policyBlock(provider, content, await requestCountry(), Boolean(process.env.VERCEL));
  if (blocked) return blocked;
  return (await capReached()) ? "cap" : "ok";
}
