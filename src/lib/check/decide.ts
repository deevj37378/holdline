import type { Source, SignalKind } from "./rules";
import type { Advice, PatternId } from "./patterns";

/**
 * The one place a check's result is chosen. Pure and tested.
 * Three results, never "safe", never a score. One approved exception (Deev, 24 Dec): when part of the check
 * didn't run and code found nothing, the answer is "incomplete": not a verdict, and never a warning without a reason.
 */
export type Result = "stop" | "check_first" | "nothing_found" | "incomplete";

export const HEADINGS: Record<Result, string> = {
  stop: "Stop. Don't click, pay or reply.",
  check_first: "Check another way first.",
  nothing_found: "We found no warning signs. That doesn't mean it's genuine.",
  incomplete: "We couldn't finish this check.",
};
export const COULDNT_CHECK_ALL = "We couldn't check everything";

/** Something that counts toward the result. `quote` is exact text from what was checked. */
export type Finding =
  | { level: "stop"; kind: "dangerous_link"; quote: string; threat: string }
  | { level: "stop"; kind: "lookalike"; quote: string; org: string; official: string; reason: string }
  | { level: "stop"; kind: "rule"; quote: string; ruleId: string; reason: string; source: Source; by: "code" | "ai" }
  /** A combination of facts from the pattern table (patterns.ts). Stop only when code confirmed it. */
  | { level: "stop" | "check_first"; kind: "pattern"; quote: string; pattern: PatternId; name: string; source: Source; advice: Advice; by: "ai" | "call" }
  | { level: "check_first"; kind: "link_trick"; quote: string; trick: string }
  | { level: "check_first"; kind: "new_domain"; quote: string; days: number }
  | { level: "check_first"; kind: "brand_mention"; quote: string; org: string; official: string }
  | { level: "check_first"; kind: "signal"; quote: string; signal: SignalKind; by: "code" | "ai" }
  | { level: "check_first"; kind: "injection"; quote: string; label: string }
  /** The AI read a request a rule covers, but code couldn't confirm it in the sentence, so it's only "check first". */
  | { level: "check_first"; kind: "possible_rule"; quote: string; ruleId: string; reason: string }
  /** Only a picture was checked: everything came through the AI's reading of it. */
  | { level: "check_first"; kind: "screenshot_only"; quote: string }
  | { level: "check_first"; kind: "call"; quote: string; signal: CallSignal };

export type CallSignal = "claimed_org_asked_secret_info" | "asked_to_pay" | "asked_install" | "asked_secrecy" | "threatened" | "they_called_first" | "stay_on_line";

export type CheckStatus = "found" | "nothing" | "failed" | "skipped";
/** What was checked, for "What we checked and couldn't check". `skipped` = not relevant to this input. */
export type CheckLog = { id: string; label: string; status: CheckStatus; note?: string };

export type Decision = {
  result: Result;
  heading: string;
  couldntCheckAll: boolean;
  reasons: Finding[];
  checks: CheckLog[];
  /** Advice that fits what was found; absent means the general advice. */
  advice?: Advice;
};

/** Advice for a code rule. */
const RULE_ADVICE: Record<string, Advice> = {
  share_code: "code",
  share_pin_password: "code",
  safe_account: "safe_account",
  gift_cards: "gift_or_crypto",
  crypto_or_wire: "gift_or_crypto",
  remote_access: "remote",
  pay_for_job: "job",
  parcel_fee_link: "delivery",
  romance_money: "new_friend",
};

/** Plain-language order: the most decisive reasons first. */
const ORDER: Finding["kind"][] = ["dangerous_link", "lookalike", "rule", "pattern", "call", "screenshot_only", "possible_rule", "injection", "link_trick", "brand_mention", "new_domain", "signal"];
const SIGNAL_ORDER: SignalKind[] = [
  "secrecy",
  "threat",
  "new_bank_details",
  "family_emergency",
  "private_details",
  "login_link",
  "payment",
  "urgency",
  "reward",
  "investment",
  "romance",
  "job_offer",
];

export function decide(findings: Finding[], checks: CheckLog[]): Decision {
  const failed = checks.some((c) => c.status === "failed");
  const anyStop = findings.some((f) => f.level === "stop");
  const anyCheck = findings.length > 0;
  // Something found decides. Nothing found but part of the check didn't run: we can't say either way.
  const result: Result = anyStop ? "stop" : anyCheck ? "check_first" : failed ? "incomplete" : "nothing_found";

  // One reason per kind of thing (and per rule/signal), most decisive first, at most three.
  const seen = new Set<string>();
  const sorted = [...findings].sort((a, b) => {
    if (a.level !== b.level) return a.level === "stop" ? -1 : 1;
    const k = ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind);
    if (k) return k;
    if (a.kind === "signal" && b.kind === "signal") return SIGNAL_ORDER.indexOf(a.signal) - SIGNAL_ORDER.indexOf(b.signal);
    return 0;
  });
  const reasons: Finding[] = [];
  for (const f of sorted) {
    const key =
      f.kind === "rule" || f.kind === "possible_rule"
        ? `rule:${f.ruleId}`
        : f.kind === "pattern"
          ? `pattern:${f.pattern}`
          : f.kind === "signal"
            ? `signal:${f.signal}`
            : f.kind === "call"
              ? `call:${f.signal}`
              : f.kind;
    if (seen.has(key)) continue;
    seen.add(key);
    reasons.push(f);
    if (reasons.length === 3) break;
  }
  // Advice from the most decisive thing found; family messages never get bank-card advice.
  let advice: Advice | undefined;
  for (const f of sorted) {
    if (f.kind === "pattern") advice = f.advice;
    else if (f.kind === "rule") advice = RULE_ADVICE[f.ruleId];
    if (advice) break;
  }
  if (!advice && findings.some((f) => f.kind === "signal" && f.signal === "family_emergency")) advice = "family_old_number";
  return { result, heading: HEADINGS[result], couldntCheckAll: failed, reasons, checks, advice };
}
