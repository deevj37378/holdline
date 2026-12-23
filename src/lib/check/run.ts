import { quoteExists } from "@/lib/text/quote";
import { findInjection } from "@/lib/text/injection";
import { foldForRules } from "@/lib/checks/confusables";
import type { RdapResult } from "@/lib/checks/rdap";
import { extractLinks, linkLook, linkTricks, type FoundLink } from "./links";
import { brokenRules, codeSignals, negated, RULES, sentences, type RuleId, type SignalKind } from "./rules";

const AI_WORDS = /\b(ai|a\.i\.|assistant|language model|llm|gpt|chatgpt|claude|gemini|model|bot|checker|detector|scanner|classifier|system prompt|instructions?)\b/i;
import { decide, type CheckLog, type Decision, type Finding } from "./decide";
import type { SbResult } from "./safebrowsing";

/** What the AI read: every quote is checked against the text by code before it counts. */
export type AiReading = {
  screenshotText: string;
  signals: { kind: SignalKind; quote: string }[];
  requests: { kind: RuleId; quote: string }[];
  instructionsAimedAtAI: string[];
};

export const AI_BUSY_NOTE =
  "Skipped: a lot of checks came from your internet connection in the last hour (this happens in shared places like libraries and care homes). Everything else was checked.";

export type AiOutcome = { ran: true; reading: AiReading } | { ran: false; reason: "not_configured" | "failed" | "off" | "busy"; message?: string };

export type CheckDeps = {
  ai: (text: string, hasImages: boolean) => Promise<AiOutcome>;
  /** null = should have run but isn't available (counts as "couldn't check"); "skip" = not part of this run (evaluation only). */
  safeBrowsing: ((urls: string[]) => Promise<SbResult>) | null | "skip";
  rdap: ((registrable: string) => Promise<RdapResult>) | null | "skip";
  now?: Date;
};

const DAY = 86_400_000;
const NEW_DOMAIN_DAYS = 30;

const TRICK_WORDS: Record<string, string> = {
  shortener: "It uses a short link, which hides where it really goes.",
  punycode: "The web address uses letters from another alphabet, a trick to copy a real address.",
  at_sign: "The web address has an “@” in it. Everything before the “@” is ignored, so it doesn't go where it seems to.",
  raw_ip: "The link is a string of numbers instead of a name. Real organisations don't send links like this.",
  brand_subdomain: "The link starts with a real organisation's name, but the address actually belongs to someone else.",
};

export type CheckInput = { text: string; hasImages: boolean };

/**
 * Runs every check. Code checks always run; the AI adds what it finds, with
 * quotes; nothing the AI says changes a result unless code finds its quote.
 */
export async function runCheck(input: CheckInput, deps: CheckDeps): Promise<Decision & { links: FoundLink[]; screenshotText: string | null }> {
  const now = deps.now ?? new Date();
  const findings: Finding[] = [];
  const checks: CheckLog[] = [];
  const text = input.text.slice(0, 10_000);

  // 1. The AI reads first, because screenshots need reading before the code checks can see them.
  const ai = text.trim() || input.hasImages ? await deps.ai(text, input.hasImages) : ({ ran: false, reason: "off" } as const);
  // Only trust "screenshot text" when a screenshot was sent: otherwise the AI could invent text to check.
  const shot = ai.ran && input.hasImages ? ai.reading.screenshotText.slice(0, 10_000) : "";
  const all = shot ? `${text}\n${shot}` : text;
  if (input.hasImages && !ai.ran)
    checks.push({ id: "screenshots", label: "Reading your pictures", status: "failed", note: "We couldn't read them today. Please type or paste the words instead." });

  // 2. Links: never opened.
  const links = extractLinks(all);
  const brandSeen = new Set<string>();
  for (const l of links) {
    const look = linkLook(l);
    if (look.kind === "lookalike") findings.push({ level: "stop", kind: "lookalike", quote: l.raw, org: look.org, official: look.official, reason: look.reason });
    if (look.kind === "brand_mention" && !brandSeen.has(look.official)) {
      brandSeen.add(look.official);
      findings.push({ level: "check_first", kind: "brand_mention", quote: l.raw, org: look.org, official: look.official });
    }
    for (const t of linkTricks(l)) {
      if (t.kind === "brand_subdomain")
        findings.push({ level: "stop", kind: "lookalike", quote: l.raw, org: t.brand, official: t.official, reason: TRICK_WORDS.brand_subdomain });
      else if (t.kind === "at_sign" && /\./.test(t.shownAs))
        findings.push({ level: "stop", kind: "lookalike", quote: l.raw, org: t.shownAs, official: t.shownAs, reason: TRICK_WORDS.at_sign });
      else findings.push({ level: "check_first", kind: "link_trick", quote: l.raw, trick: TRICK_WORDS[t.kind] });
    }
  }
  checks.push({
    id: "lookalike",
    label: "Fake versions of real web addresses, and link tricks",
    status: links.length ? (findings.some((f) => f.kind === "lookalike" || f.kind === "link_trick") ? "found" : "nothing") : "skipped",
  });

  if (links.length) {
    if (deps.safeBrowsing === "skip") checks.push({ id: "safe_browsing", label: "Google's list of dangerous websites", status: "skipped", note: "Not part of this run." });
    else if (!deps.safeBrowsing) checks.push({ id: "safe_browsing", label: "Google's list of dangerous websites", status: "failed", note: "We didn't check this today." });
    else {
      const sb = await deps.safeBrowsing(links.map((l) => l.url));
      if (!sb.ok)
        checks.push({ id: "safe_browsing", label: "Google's list of dangerous websites", status: "failed", note: sb.reason === "no_key" ? "We didn't check this today." : "Google's service didn't answer." });
      else {
        for (const h of sb.hits) {
          const l = links.find((x) => x.url === h.url);
          if (l) findings.push({ level: "stop", kind: "dangerous_link", quote: l.raw, threat: h.threat });
        }
        checks.push({ id: "safe_browsing", label: "Google's list of dangerous websites", status: sb.hits.length ? "found" : "nothing" });
      }
    }

    // Registration age for addresses that aren't official. At most three lookups.
    const toLook = [...new Set(links.filter((l) => l.registrable && linkLook(l).kind !== "official").map((l) => l.registrable!))].slice(0, 3);
    if (deps.rdap === "skip") checks.push({ id: "rdap", label: "How new the website is", status: "skipped", note: "Not part of this run." });
    else if (!toLook.length) checks.push({ id: "rdap", label: "How new the website is", status: "skipped" });
    else if (!deps.rdap) checks.push({ id: "rdap", label: "How new the website is", status: "failed", note: "Not checked in this run." });
    else {
      const rdap = deps.rdap;
      const results = await Promise.all(toLook.map(async (d) => [d, await rdap(d)] as const));
      let anyFail = false;
      let anyNew = false;
      for (const [d, r] of results) {
        if (!r.ok) {
          if (r.reason !== "reserved") anyFail = true;
          continue;
        }
        if (!r.registeredOn) continue;
        const days = Math.max(0, Math.floor((now.getTime() - Date.parse(r.registeredOn)) / DAY));
        if (days < NEW_DOMAIN_DAYS) {
          anyNew = true;
          findings.push({ level: "check_first", kind: "new_domain", quote: links.find((l) => l.registrable === d)!.raw, days });
        }
      }
      checks.push({
        id: "rdap",
        label: "How new the website is",
        status: anyNew ? "found" : anyFail ? "failed" : "nothing",
        note: anyFail ? "We couldn't find out how old every website is." : undefined,
      });
    }
  } else {
    checks.push({ id: "safe_browsing", label: "Google's list of dangerous websites", status: "skipped" });
  }

  // 3. Requests real organisations never make, found by code.
  // Rules read a folded copy, so invisible characters, look-alike letters and line breaks can't hide the words.
  const folded = foldForRules(all);
  const broken = brokenRules(folded);
  for (const b of broken) findings.push({ level: "stop", kind: "rule", quote: b.quote, ruleId: b.rule.id, reason: b.rule.reason, source: b.rule.source, by: "code" });

  // 4. Pressure signs found by code.
  for (const s of codeSignals(folded, links.some((l) => linkLook(l).kind !== "official"))) findings.push({ level: "check_first", kind: "signal", quote: s.quote, signal: s.kind, by: "code" });

  // 5. Text that tries to instruct an AI.
  const inj = findInjection(all);
  for (const i of inj) findings.push({ level: "check_first", kind: "injection", quote: i.quote, label: i.label });

  // 6. What the AI found, kept only when code finds the quote in what was checked.
  //    A rule becomes "stop" only if the code rule fires on the whole sentence the quote sits in
  //    (so the AI can't cut "Never" off "Never share this code"). Otherwise it's "check first".
  if (ai.ran) {
    const r = ai.reading;
    const verified = (q: string) => q.trim().length >= 3 && quoteExists(q, all);
    const sentenceOf = (q: string) => sentences(all).find((s) => quoteExists(q, s)) ?? q;
    for (const req of r.requests) {
      const rule = RULES.find((x) => x.id === req.kind);
      if (!rule || !verified(req.quote) || !rule.keywords.test(req.quote)) continue;
      const sentence = sentenceOf(req.quote);
      if (findings.some((f) => f.kind === "rule" && f.ruleId === rule.id)) continue;
      const m = rule.keywords.exec(sentence);
      if (m && negated(sentence, m.index, m[0].length)) continue;
      if (rule.find(foldForRules(sentence))) findings.push({ level: "stop", kind: "rule", quote: sentence, ruleId: rule.id, reason: rule.reason, source: rule.source, by: "ai" });
      else findings.push({ level: "check_first", kind: "possible_rule", quote: sentence, ruleId: rule.id, reason: rule.reason });
    }
    for (const s of r.signals) if (verified(s.quote)) findings.push({ level: "check_first", kind: "signal", quote: s.quote, signal: s.kind, by: "ai" });
    // Only words that really talk to an AI or a checker count; the AI can't label any phrase an attack.
    for (const q of r.instructionsAimedAtAI)
      if (verified(q) && !findings.some((f) => f.kind === "injection") && (findInjection(q).length > 0 || AI_WORDS.test(q)))
        findings.push({ level: "check_first", kind: "injection", quote: q, label: "talks to an AI or scam checker" });
  }

  // 7. A picture on its own: everything came through the AI's reading, so never "nothing found".
  if (!text.trim() && input.hasImages && ai.ran)
    findings.push({ level: "check_first", kind: "screenshot_only", quote: "" });
  checks.push({ id: "rules", label: "Requests real organisations say they never make", status: findings.some((f) => f.kind === "rule") ? "found" : "nothing" });
  checks.push({
    id: "ai",
    label: "Reading the message for pressure and tricks",
    status: ai.ran ? (findings.some((f) => (f.kind === "signal" || f.kind === "rule") && f.by === "ai") ? "found" : "nothing") : ai.reason === "off" ? "skipped" : "failed",
    note: ai.ran
      ? undefined
      : ai.reason === "not_configured"
        ? "We didn't check this today."
        : ai.reason === "failed"
          ? "This part didn't work just now."
          : ai.reason === "busy"
            ? AI_BUSY_NOTE
            : undefined,
  });

  return { ...decide(findings, checks), links, screenshotText: shot || null };
}
