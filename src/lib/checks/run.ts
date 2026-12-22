import { domainToASCII } from "node:url";
import { compareToOfficial, defang } from "./domain";
import { matchingRules, type ClaimFields } from "./process-rules";
import type { ClaimStatus } from "./status";
import type { RdapResult } from "./rdap";

export type CheckDraft = {
  kind: "domain" | "process";
  status: ClaimStatus;
  summary: string;
  whatWasChecked: string;
  cannotProve: string;
  sourceUrl: string | null;
  sourceTitle: string | null;
  details: Record<string, unknown>;
};

export function processChecks(c: ClaimFields): CheckDraft[] {
  return matchingRules(c).map((r) => ({
    kind: "process",
    status: "contradicted",
    summary: `${r.generalStatement} For example, ${r.publisher} says: “${r.policy}”`,
    whatWasChecked: `Compared what was asked with ${r.publisher}'s published policy (read ${r.checkedOn}).`,
    cannotProve: r.cannotProve,
    sourceUrl: r.sourceUrl,
    sourceTitle: r.sourceTitle,
    details: { ruleId: r.id, ruleTitle: r.title },
  }));
}

const DAY = 86_400_000;

export function domainCheck(registrable: string, rdap: RdapResult | null, now = new Date()): CheckDraft {
  const cmp = compareToOfficial(registrable);
  const ascii = domainToASCII(registrable);
  const shown = ascii && ascii !== registrable ? `${defang(registrable)} (written ${defang(ascii)})` : defang(registrable);
  if (cmp.kind === "official") {
    return {
      kind: "domain",
      // A real address proves little: scammers often mention real sites. Never shown as "Matches".
      status: "cannot_confirm",
      summary: `${shown} is the real address of ${cmp.official.org}. Scammers often mention real addresses, so this doesn't confirm who sent the message.`,
      whatWasChecked: "Compared the address with our list of official addresses.",
      cannotProve: "That the message really came from them. Anyone can paste a real address into a message.",
      sourceUrl: cmp.official.sourceUrl,
      sourceTitle: cmp.official.org,
      details: { domain: registrable, official: cmp.official.domain, fictional: Boolean(cmp.official.fictional) },
    };
  }
  if (cmp.kind === "lookalike") {
    return {
      kind: "domain",
      status: "contradicted",
      summary: `${shown} looks like ${defang(cmp.official.domain)} (${cmp.official.org}) but isn't it. ${cmp.reason}`,
      whatWasChecked: "Compared the address, letter by letter, with our list of official addresses.",
      cannotProve: "Who owns the look-alike address. Look-alike addresses are a common trick, but a few are harmless.",
      sourceUrl: cmp.official.sourceUrl,
      sourceTitle: cmp.official.org,
      details: { domain: registrable, official: cmp.official.domain, reason: cmp.reason, fictional: Boolean(cmp.official.fictional) },
    };
  }
  if (cmp.kind === "brand_mention") {
    return {
      kind: "domain",
      status: "cannot_confirm",
      summary: `${shown} uses the name "${cmp.brand.toUpperCase()}" but isn't ${defang(cmp.official.domain)}. Some real organisations use addresses like this, so this alone doesn't show anything.`,
      whatWasChecked: "Compared the address with our list of official addresses.",
      cannotProve: "Who owns the address. Check it on the organisation's own website.",
      sourceUrl: cmp.official.sourceUrl,
      sourceTitle: cmp.official.org,
      details: { domain: registrable, official: cmp.official.domain, brand: cmp.brand },
    };
  }
  // Not on our list: report registration age if RDAP knows it. Never "bad" for a missing date.
  if (rdap?.ok && rdap.registeredOn) {
    const days = Math.max(0, Math.floor((now.getTime() - Date.parse(rdap.registeredOn)) / DAY));
    return {
      kind: "domain",
      status: "cannot_confirm",
      summary:
        days < 90
          ? `${shown} was registered ${days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"} ago`} (${rdap.registeredOn}). Very new addresses are common in scams.`
          : `${shown} was registered on ${rdap.registeredOn}.`,
      whatWasChecked: "Looked up the registration date in the public domain registry (RDAP). We did not visit the site.",
      cannotProve: "Who runs the site, or whether it's genuine. Age alone proves nothing either way.",
      sourceUrl: rdap.rdapUrl,
      sourceTitle: "RDAP registry record",
      details: { domain: registrable, registeredOn: rdap.registeredOn, ageDays: days, registrar: rdap.registrar },
    };
  }
  const why =
    !rdap || !rdap.ok
      ? rdap && !rdap.ok && rdap.reason === "reserved"
        ? "This is a reserved example address, so there's no registry record to look up."
        : "The registry didn't give a registration date."
      : "The registry record has no registration date.";
  return {
    kind: "domain",
    status: "cannot_confirm",
    summary: `${shown}: ${why}`,
    whatWasChecked: "Tried to look up the registration date in the public registry (RDAP). We did not visit the site.",
    cannotProve: "Anything about the site. A missing date is not a warning sign.",
    sourceUrl: null,
    sourceTitle: null,
    details: { domain: registrable, rdap: rdap && !rdap.ok ? rdap.reason : "no_date" },
  };
}
