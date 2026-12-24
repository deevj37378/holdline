import { quoteExists } from "@/lib/text/quote";
import { findInjection } from "@/lib/text/injection";
import { foldForRules } from "@/lib/checks/confusables";
import type { RdapResult } from "@/lib/checks/rdap";
import { extractLinks, linkLook, linkTricks, type FoundLink } from "./links";
import { brokenRules, codeSignals, negated, sentences, warnsAgainst, type SignalKind } from "./rules";
import { ACTION_WORDS, hasSuppliedCode, matchPatterns, type Action, type CheckedAction, type Direction, type Facts, type PatternId, type Sender, type Situation } from "./patterns";

const AI_WORDS = /\b(ai|a\.i\.|assistant|language model|llm|gpt|chatgpt|claude|gemini|model|bot|checker|detector|scanner|classifier|system prompt|instructions?)\b/i;
import { decide, type CheckLog, type Decision, type Finding } from "./decide";
import type { SbResult } from "./safebrowsing";

/** What the AI read: every quote is checked against the text by code before it counts. */
export type AiReading = {
  screenshotText: string;
  sender: Sender;
  situation: Situation;
  situationQuote: string;
  actions: { what: Action; direction: Direction; quote: string }[];
  signals: { kind: SignalKind; quote: string }[];
  instructionsAimedAtAI: string[];
};

export const AI_BUSY_NOTE =
  "Skipped: a lot of checks came from your internet connection in the last hour (this happens in shared places like libraries and care homes). Everything else was checked.";

export type AiOutcome = { ran: true; reading: AiReading } | { ran: false; reason: "not_configured" | "failed" | "off" | "busy" | "slow" | "allowance"; message?: string };

/** The code result never waits longer than this for the AI (longer with pictures, which only the AI can read). */
export const AI_DEADLINE_MS = 10_000;
export const AI_DEADLINE_IMAGES_MS = 25_000;
export const AI_ALLOWANCE_NOTE = "HoldLine has used today's free AI allowance, so this part wasn't checked. Everything else was.";
export const AI_SLOW_NOTE = "The AI took too long, so this part wasn't checked. The result above is from the checks that run in code.";

/** Races the AI against the clock. A late answer is ignored. */
export function withDeadline(p: Promise<AiOutcome>, ms: number): Promise<AiOutcome> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<AiOutcome>((r) => {
    t = setTimeout(() => r({ ran: false, reason: "slow" }), ms);
  });
  return Promise.race([p.catch((): AiOutcome => ({ ran: false, reason: "failed" })), late]).finally(() => clearTimeout(t));
}

export type CheckDeps = {
  ai: (text: string, hasImages: boolean) => Promise<AiOutcome>;
  /** null = should have run but isn't available (counts as "couldn't check"); "skip" = not part of this run (evaluation only). */
  safeBrowsing: ((urls: string[]) => Promise<SbResult>) | null | "skip";
  rdap: ((registrable: string) => Promise<RdapResult>) | null | "skip";
  now?: Date;
};

const DAY = 86_400_000;
const NEW_DOMAIN_DAYS = 30;

export const TRICK_WORDS: Record<string, string> = {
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
export async function runCheck(
  input: CheckInput,
  deps: CheckDeps,
): Promise<Decision & { links: FoundLink[]; screenshotText: string | null; facts: { sender: Sender; situation: Situation } | null }> {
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
  const lk = await checkLinks(all, deps, now);
  findings.push(...lk.findings);
  checks.push(...lk.checks);
  const links = lk.links;

  // 3. Requests real organisations never make, found by code.
  // Rules read a folded copy, so invisible characters, look-alike letters and line breaks can't hide the words.
  const folded = foldForRules(all);
  const unofficialLink = links.some((l) => linkLook(l).kind !== "official");
  const broken = brokenRules(folded, unofficialLink);
  for (const b of broken) findings.push({ level: "stop", kind: "rule", quote: b.quote, ruleId: b.rule.id, reason: b.rule.reason, source: b.rule.source, by: "code" });

  // 4. Pressure signs found by code.
  for (const s of codeSignals(folded, unofficialLink)) findings.push({ level: "check_first", kind: "signal", quote: s.quote, signal: s.kind, by: "code" });

  // 5. Text that tries to instruct an AI.
  const inj = findInjection(all);
  for (const i of inj) findings.push({ level: "check_first", kind: "injection", quote: i.quote, label: i.label });

  // 6. What the AI found, kept only when code finds the quote in what was checked.
  let familyMoney = false;
  if (ai.ran) {
    const r = ai.reading;
    const verified = (q: string) => q.trim().length >= 3 && quoteExists(q, all);
    const sentenceOf = (q: string) => sentences(all).find((x) => quoteExists(q, x)) ?? q;

    // Facts. Code checks every quote, and checks the direction against the whole sentence, so the
    // AI can't cut "Never" off "Never share this code" or turn "Scammers may ask you to…" into a request.
    const actions: CheckedAction[] = [];
    // Facts code can confirm: "call the number in the message" needs a phone number in it; "open the link" needs a link.
    const hasPhone = /(?:\+?\d[\d\s().-]{6,}\d)/.test(all);
    for (const a of r.actions) {
      if (!verified(a.quote)) continue;
      if (a.what === "call_number_in_message" && !hasPhone) continue;
      if (a.what === "open_link_in_message" && !links.length) continue;
      const sentence = sentenceOf(a.quote);
      const words = ACTION_WORDS[a.what];
      const m = words ? new RegExp(words.source, "iu").exec(foldForRules(sentence)) : null;
      const warned = warnsAgainst(foldForRules(sentence)) || (m ? negated(foldForRules(sentence), m.index, m[0].length) : false);
      actions.push({
        what: a.what,
        direction: a.direction === "asks_reader" && !warned ? "asks_reader" : "tells_reader_not_to",
        quote: a.quote,
        words: words ? words.test(foldForRules(a.quote)) : false,
      });
    }
    const signals = new Set<string>(findings.flatMap((f) => (f.kind === "signal" ? [f.signal] : [])));
    for (const sg of r.signals) if (verified(sg.quote)) signals.add(sg.kind);
    const facts: Facts = {
      sender: r.sender,
      situation: r.situation,
      actions,
      hasLinks: links.length > 0,
      officialLinksOnly: links.length > 0 && links.every((l) => linkLook(l).kind === "official"),
      signals,
      situationQuote: verified(r.situationQuote) ? r.situationQuote : null,
      suppliedCode: hasSuppliedCode(all),
    };

    // The pattern table chooses. A code rule already covering the same request isn't repeated.
    const COVERED: Partial<Record<PatternId, string>> = { code: "share_code", safe_account: "safe_account", gift_cards: "gift_cards", crypto: "crypto_or_wire", remote_access: "remote_access" };
    for (const h of matchPatterns(facts)) {
      const rule = COVERED[h.pattern.id];
      if (rule && findings.some((f) => f.kind === "rule" && f.ruleId === rule)) continue;
      findings.push({ level: h.result, kind: "pattern", quote: h.quote, pattern: h.pattern.id, name: h.pattern.name, source: h.pattern.source, advice: h.pattern.advice, by: "ai" });
    }

    for (const sg of r.signals) if (verified(sg.quote)) findings.push({ level: "check_first", kind: "signal", quote: sg.quote, signal: sg.kind, by: "ai" });
    familyMoney = r.sender === "family_or_friend" && actions.some((a) => a.direction === "asks_reader" && (a.what === "send_money" || a.what === "buy_gift_cards"));
    // Only words that really talk to an AI or a checker count; the AI can't label any phrase an attack.
    for (const q of r.instructionsAimedAtAI)
      if (verified(q) && !findings.some((f) => f.kind === "injection") && (findInjection(q).length > 0 || AI_WORDS.test(q)))
        findings.push({ level: "check_first", kind: "injection", quote: q, label: "talks to an AI or scam checker" });

    // A notice that only mentions everyday things (a payment, a deadline, a consequence, an ID), asks for
    // nothing risky, and has no links or only official ones: those words alone don't make it a warning sign.
    // With official links the route itself is real, so more situations qualify; with no links only notices do.
    const official = facts.officialLinksOnly;
    const NOTICE: Situation[] = ["routine_notice", "security_warning_or_advice", "account_problem"];
    const NEVER_CALM: Situation[] = ["unexpected_money", "recover_lost_money", "investment_or_pension_offer", "wrong_number_or_new_friend", "job_offer", "emergency_or_favour"];
    const RISKY: Action[] = ["tell_code", "enter_code_on_site", "hand_over_card_or_cash", "buy_gift_cards", "pay_crypto", "send_money", "pay_fee_to_get_money", "move_money_to_protect_it", "install_or_share_screen", "give_personal_details", "call_number_in_message"];
    const risky = actions.some((a) => a.direction === "asks_reader" && RISKY.includes(a.what) && !(official && (a.what === "give_personal_details" || a.what === "pay_fee_to_get_money")));
    const DROPPABLE = new Set<string>(["payment", "urgency", "threat", "private_details", ...(facts.hasLinks ? [] : ["reward"])]);
    // The AI's description alone can't clear what code found: it needs a code-checked quote showing the situation,
    // and a phone number in the text keeps code's own signs (a "call this number now" notice is a classic scam).
    const codeFound = findings.some((f) => f.kind === "signal" && f.by === "code");
    const calm =
      (official ? !NEVER_CALM.includes(r.situation) : !facts.hasLinks && NOTICE.includes(r.situation)) &&
      facts.situationQuote !== null &&
      !(codeFound && hasPhone) &&
      !risky &&
      findings.length > 0 &&
      findings.every((f) => f.kind === "signal" && DROPPABLE.has(f.signal));
    if (calm) findings.length = 0;
  }

  // 7. A picture on its own: everything came through the AI's reading, so never "nothing found".
  if (!text.trim() && input.hasImages && ai.ran)
    findings.push({ level: "check_first", kind: "screenshot_only", quote: "" });
  checks.push({ id: "rules", label: "Requests real organisations say they never make", status: findings.some((f) => f.kind === "rule") ? "found" : "nothing" });
  checks.push({
    id: "ai",
    label: "Reading the message for pressure and tricks",
    status: ai.ran ? (findings.some((f) => (f.kind === "signal" || f.kind === "rule" || f.kind === "pattern") && f.by === "ai") ? "found" : "nothing") : ai.reason === "off" ? "skipped" : "failed",
    note: ai.ran
      ? undefined
      : ai.reason === "not_configured"
        ? "We didn't check this today."
        : ai.reason === "failed"
          ? "This part didn't work just now."
          : ai.reason === "busy"
            ? AI_BUSY_NOTE
            : ai.reason === "slow"
              ? AI_SLOW_NOTE
              : ai.reason === "allowance"
                ? AI_ALLOWANCE_NOTE
                : undefined,
  });

  const decision = decide(findings, checks);
  // Someone who says they're family and asks for money: ring them on the number you already had, never bank-card advice.
  if (familyMoney && decision.result !== "nothing_found" && (!decision.advice || decision.advice === "details")) decision.advice = "family_old_number";
  return { ...decision, links, screenshotText: shot || null, facts: ai.ran ? { sender: ai.reading.sender, situation: ai.reading.situation } : null };
}

/** Links in some text, checked without opening them: look-alikes, link tricks, Google's list and website age. Also used by "I'm about to pay someone". */
export async function checkLinks(all: string, deps: Pick<CheckDeps, "safeBrowsing" | "rdap">, now: Date): Promise<{ links: FoundLink[]; findings: Finding[]; checks: CheckLog[] }> {
  const findings: Finding[] = [];
  const checks: CheckLog[] = [];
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
  return { links, findings, checks };
}
