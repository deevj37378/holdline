import { defang, defangText } from "@/lib/checks/domain";
import type { CheckLog, Decision, Finding, Result } from "./decide";
import type { Source, SignalKind } from "./rules";
import { SB_ADVISORY_URL, THREAT_WORDS } from "./safebrowsing";
import { FTC_SECRET, TAKE_FIVE_BANK_DETAILS } from "./rules";
import { AI_BUSY_NOTE } from "./run";
import { ADVICE } from "./patterns";

/** What the page shows. Plain words; quotes are defanged so nothing in them can be clicked. */
export type ReasonView = { text: string; quote: string | null; source: Source | null; google: { learnMore: string } | null; byAi: boolean };
export type CheckView = {
  result: Result;
  heading: string;
  couldntCheckAll: boolean;
  reasons: ReasonView[];
  action: { title: string; detail: string };
  checks: CheckLog[];
  fromScreenshot: boolean;
  readAloud: string;
};

export const SIGNAL_WORDS: Record<SignalKind, string> = {
  urgency: "It rushes you to act quickly.",
  secrecy: "It asks you to keep it secret.",
  threat: "It warns that something bad will happen if you don't act.",
  reward: "It promises money, a prize or a refund.",
  new_bank_details: "It says the bank details for a payment have changed.",
  family_emergency: "It says a family member is in trouble or has a new number.",
  romance: "It comes from someone building a close relationship who brings up money.",
  investment: "It promises unusually good returns from an investment.",
  job_offer: "It offers a job that needs money or private details first.",
  payment: "It asks for a payment.",
  login_link: "It asks you to sign in or confirm details through a link.",
  private_details: "It asks for private details.",
};

export const SIGNAL_SOURCE: Partial<Record<SignalKind, Source>> = { secrecy: FTC_SECRET, new_bank_details: TAKE_FIVE_BANK_DETAILS };

function reasonFor(f: Finding): ReasonView {
  const base = { quote: f.quote ? defangText(f.quote) : null, source: null, google: null, byAi: false };
  switch (f.kind) {
    case "dangerous_link":
      return {
        ...base,
        text: `${THREAT_WORDS[f.threat]?.label ?? "Suspected unsafe site"}. Google's Safe Browsing list includes this link. Advisory provided by Google.`,
        google: { learnMore: THREAT_WORDS[f.threat]?.learnMore ?? SB_ADVISORY_URL },
      };
    case "lookalike":
      return { ...base, text: `This link looks like it's from ${f.org} (${defang(f.official)}), but it isn't. ${f.reason}` };
    case "rule":
      return { ...base, text: f.reason, source: f.source, byAi: f.by === "ai" };
    case "pattern":
      return { ...base, text: f.name, source: f.source, byAi: f.by === "ai" };
    case "link_trick":
      return { ...base, text: f.trick };
    case "new_domain":
      return { ...base, text: `This website was set up ${f.days === 0 ? "today" : `${f.days} day${f.days === 1 ? "" : "s"} ago`}. Brand-new websites are common in scams.` };
    case "brand_mention":
      return { ...base, text: `This link uses the name ${f.org}, but it isn't their main address (${defang(f.official)}). Check on their real website instead.` };
    case "signal":
      return { ...base, text: SIGNAL_WORDS[f.signal], source: SIGNAL_SOURCE[f.signal] ?? null, byAi: f.by === "ai" };
    case "injection":
      return { ...base, text: "It has words aimed at tricking checking tools like this one. Genuine messages don't do that." };
    case "possible_rule":
      return { ...base, text: `It may be asking for something real organisations don't ask for. ${f.reason}` };
    case "screenshot_only":
      return { ...base, quote: null, text: "We could only read your picture with AI, so we can't be sure we saw everything in it. If you can, paste the words too." };
    case "call":
      return { ...base, text: f.quote, quote: null };
  }
}

function actionFor(d: Decision): CheckView["action"] {
  // Advice that fits what was found comes first: ring family on the old number, look at the statement…
  if (d.advice && d.result !== "nothing_found") return ADVICE[d.advice];
  const site = d.reasons.find((r) => r.kind === "lookalike" || r.kind === "brand_mention");
  const where = site && "official" in site && site.official.includes(".") ? `type ${defang(site.official).replace(/\[\.\]/g, ".")} into your browser yourself` : "use a number or website you find yourself";
  if (d.result === "stop")
    return {
      title: "Don't reply, and don't use any link or number in it.",
      detail: `If you're worried it might be real, contact them another way: ${where}, or call the number on the back of your card. Then you can delete it.`,
    };
  if (d.result === "check_first")
    return {
      title: "Contact them another way before you do anything.",
      detail: `Don't use the links or numbers in the message. ${where[0].toUpperCase()}${where.slice(1)}, or call the number on the back of your card or on a letter you already have.`,
    };
  return { title: "If you're still unsure, ask someone you trust.", detail: "A second opinion is always fine. Real organisations won't mind you checking." };
}

export function present(d: Decision & { screenshotText?: string | null }): CheckView {
  const reasons = d.reasons.map(reasonFor);
  const failed = d.checks.filter((c) => c.status === "failed");
  const plain = { quote: null, source: null, google: null, byAi: false };
  // A picture we couldn't read is the first thing to say: the person needs to do something about it.
  if (failed.some((c) => c.id === "screenshots")) reasons.unshift({ ...plain, text: "We couldn't read your picture. Please type or paste the words from it, then check again." });
  else if (failed.length && reasons.length < 3)
    reasons.push({
      ...plain,
      text: failed.some((c) => c.note === AI_BUSY_NOTE)
        ? "We didn't use the AI for this check, because a lot of checks came from your internet connection in the last hour. Everything else was checked. The list at the bottom says more."
        : "Some of our checks didn't run, so this answer is less certain. The list at the bottom shows which.",
    });
  const action = actionFor(d);
  const heading = d.couldntCheckAll && d.result === "check_first" ? `${d.heading} We couldn't check everything.` : d.heading;
  return {
    result: d.result,
    heading,
    couldntCheckAll: d.couldntCheckAll,
    reasons,
    action,
    checks: d.checks,
    fromScreenshot: Boolean(d.screenshotText),
    readAloud: [heading, ...reasons.map((r) => r.text), action.title, action.detail].join(" "),
  };
}
