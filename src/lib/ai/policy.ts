import type { Provider } from "./config";

/**
 * What may be sent to the AI. "builder_written" is text HoldLine's team wrote for
 * evaluation (never shown as part of the product). Everything a person brings is "private".
 */
export type ContentKind = "builder_written" | "private";

export type ProviderTerms = { name: string; url: string; readOn: string; summary: string };

/** Each provider's data terms, as read on the date given. The privacy page shows these. */
export const PROVIDER_TERMS: Record<Provider, ProviderTerms> = {
  claude: {
    name: "Anthropic (Claude API)",
    url: "https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data",
    readOn: "2026-12-22",
    summary: "Deletes API inputs and outputs within 30 days, except where longer retention is needed to enforce its Usage Policy (up to 2 years) or where the law requires it.",
  },
  cloudflare: {
    name: "Cloudflare Workers AI",
    url: "https://developers.cloudflare.com/workers-ai/platform/data-usage/",
    readOn: "2026-12-23",
    summary: "Standard requests aren't kept after processing (with limited exceptions, such as legal obligations) and aren't used to train AI models.",
  },
  groq: {
    name: "Groq",
    url: "https://console.groq.com/docs/your-data",
    readOn: "2026-12-23",
    summary: "Not kept by default, but may be logged for up to 30 days for reliability and abuse checks unless Zero Data Retention is turned on.",
  },
  "gemini-free": {
    name: "Google Gemini API (unpaid tier)",
    url: "https://ai.google.dev/gemini-api/terms",
    readOn: "2026-12-23",
    summary: "Google may use what is sent to improve its products, and people may read it. Used only for made-up evaluation text.",
  },
};

/** Kept for links elsewhere. */
export const GEMINI_TERMS_URL = PROVIDER_TERMS["gemini-free"].url;

const PAID_ONLY_COUNTRIES = new Set(
  "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO CH GB".split(" "),
);

/**
 * Whether a provider may receive a person's real messages.
 * Groq only once someone has turned on Zero Data Retention in its console and set GROQ_ZDR_CONFIRMED=true.
 */
export function mayReceivePrivate(provider: Provider, env: Record<string, string | undefined> = process.env): boolean {
  switch (provider) {
    case "claude":
    case "cloudflare":
      return true;
    case "groq":
      return env.GROQ_ZDR_CONFIRMED === "true";
    case "gemini-free":
      return false;
  }
}

export type PolicyBlock = "private" | "region";

/** `country` is null when unknown. On the live site an unknown country is treated as not allowed. */
export function policyBlock(
  provider: Provider,
  content: ContentKind,
  country: string | null,
  live: boolean,
  env: Record<string, string | undefined> = process.env,
): PolicyBlock | null {
  if (content === "private" && !mayReceivePrivate(provider, env)) return "private";
  if (provider === "gemini-free" && (country ? PAID_ONLY_COUNTRIES.has(country.toUpperCase()) : live)) return "region";
  return null;
}
