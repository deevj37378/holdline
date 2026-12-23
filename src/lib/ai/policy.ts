import type { Provider } from "./config";

/**
 * What may be sent to the AI. "fictional" is text HoldLine wrote (the sample
 * case, the example story, evaluation stories) plus practice lines typed on the
 * sample case under a notice. Everything else is "private".
 */
export type ContentKind = "fictional" | "private";

/**
 * Google's Gemini API terms (read 23 December 2026): the unpaid tier must not be
 * given sensitive or personal information, and apps offered to users in the EEA,
 * Switzerland or the UK may use only the paid tier.
 */
export const GEMINI_TERMS_URL = "https://ai.google.dev/gemini-api/terms";

const PAID_ONLY_COUNTRIES = new Set(
  "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO CH GB".split(" "),
);

export type PolicyBlock = "private" | "region";

/** `country` is null when unknown. On the live site an unknown country is treated as not allowed. */
export function policyBlock(provider: Provider, content: ContentKind, country: string | null, live: boolean): PolicyBlock | null {
  if (provider !== "gemini-free") return null;
  if (content !== "fictional") return "private";
  if (country ? PAID_ONLY_COUNTRIES.has(country.toUpperCase()) : live) return "region";
  return null;
}
