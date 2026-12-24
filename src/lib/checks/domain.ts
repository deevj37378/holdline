import { parse } from "tldts";
import { domainToUnicode } from "node:url";
import { OFFICIAL_DOMAINS, type OfficialDomain } from "./official-domains";
import { editDistance, hasNonAscii, skeleton } from "./confusables";

/** Pull candidate web addresses out of text. Never fetched. */
export function extractDomains(text: string): string[] {
  const found = new Set<string>();
  const re = /\b(?:https?:\/\/|hxxps?:\/\/|www\.)?((?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?(?:\.|\[\.\]|\(\.\)))+[\p{L}]{2,24})\b/giu;
  for (const m of text.matchAll(re)) {
    const host = m[1].replace(/\[\.\]|\(\.\)/g, ".").toLowerCase();
    const r = registrableDomain(host);
    if (r) found.add(r);
  }
  return [...found];
}

/** Registered domain via the public suffix list. ".example" is treated as a suffix. */
export function registrableDomain(hostOrUrl: string): string | null {
  const host = hostOrUrl.replace(/^[a-z]+:\/\//i, "").split(/[/?#:]/)[0].toLowerCase();
  if (/(^|\.)[^.]+\.example$/.test(host)) {
    const parts = host.split(".");
    return parts.slice(-2).join(".");
  }
  const p = parse(host, { allowPrivateDomains: false });
  if (!p.domain || !p.isIcann) return null;
  return p.domain;
}

export { defangText } from "@/lib/text/defang";

/** Display form that can't be clicked or auto-linked. */
export function defang(domain: string): string {
  return domain.replace(/\./g, "[.]");
}

export type LookalikeResult =
  | { kind: "official"; official: OfficialDomain }
  | { kind: "lookalike"; official: OfficialDomain; reason: string }
  /** Mentions a short brand name (e.g. "nhs", "irs") that real organisations also use. Not enough to contradict. */
  | { kind: "brand_mention"; official: OfficialDomain; brand: string }
  | { kind: "unrelated" };

function labelOf(registrable: string): string {
  if (registrable.endsWith(".example")) return registrable.slice(0, -".example".length);
  const p = parse(registrable);
  return (p.domainWithoutSuffix ?? registrable).toLowerCase();
}

/** Aliases too ordinary to treat as a brand in someone else's domain. */
const GENERIC_ALIASES = new Set(["police", "windows", "apple", "amazon"]);

export function compareToOfficial(registrable: string, officials = OFFICIAL_DOMAINS): LookalikeResult {
  const unicode = domainToUnicode(registrable) || registrable;
  // gov.uk and police.uk are public suffixes: any name under them is registered by the government.
  const exact = officials.find((o) => o.domain === registrable || registrable.endsWith("." + o.domain));
  if (exact) return { kind: "official", official: exact };

  const label = labelOf(unicode);
  const sk = skeleton(label);
  for (const o of officials) {
    const oLabel = labelOf(o.domain);
    const oSk = skeleton(oLabel);
    if (oLabel.length < 3) continue;
    // Same name, different ending (barclays.com vs barclays.co.uk): many real organisations own several. Not enough to contradict.
    if (label === oLabel && !hasNonAscii(unicode)) return { kind: "brand_mention", official: o, brand: oLabel };
    if (sk === oSk) {
      return {
        kind: "lookalike",
        official: o,
        reason: hasNonAscii(unicode)
          ? `Uses letters from another alphabet that look like "${oLabel}".`
          : `Spelled to look like "${oLabel}".`,
      };
    }
    if (oLabel.length >= 5 && editDistance(sk, oSk) <= (oLabel.length >= 8 ? 2 : 1)) {
      return { kind: "lookalike", official: o, reason: `One or two letters away from "${oLabel}".` };
    }
    const tokens = sk.split(/[^a-z0-9]+/).filter(Boolean);
    const rawTokens = label.split(/[-_.]/).filter(Boolean);
    // "paypa1-account-verify": one word is the name with letters swapped for look-alikes (1 for l, 0 for o).
    // Real organisations don't disguise their own name, so this is a look-alike, not just a mention.
    if (oLabel.length >= 4 && rawTokens.some((t) => t !== oLabel && skeleton(t) === oSk)) {
      return { kind: "lookalike", official: o, reason: `Spelled to look like "${oLabel}".` };
    }
    // "paypal-secure-help", "icicibank", "microsoftonline": the name plus other words. Real organisations
    // own many addresses like this, so it's only "can't confirm", never a contradiction on its own.
    if (oLabel.length >= 4 && (rawTokens.some((t) => skeleton(t) === oSk) || (tokens[0]?.includes(oSk) && sk !== oSk))) {
      return { kind: "brand_mention", official: o, brand: oLabel };
    }
    // Brand names that aren't the domain label (e.g. "hmrc" for gov.uk). Generic words are skipped.
    const brand = (o.aliases ?? []).find((a) => /^[a-z0-9]{3,}$/.test(a) && !GENERIC_ALIASES.has(a) && rawTokens.some((t) => skeleton(t) === skeleton(a)));
    if (brand) return { kind: "brand_mention", official: o, brand };
  }
  return { kind: "unrelated" };
}
