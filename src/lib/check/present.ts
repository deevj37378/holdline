import { defang, defangText } from "@/lib/checks/domain";
import type { CheckLog, Decision, Finding, Result } from "./decide";
import type { Source, SignalKind } from "./rules";
import { SB_ADVISORY_URL, THREAT_WORDS } from "./safebrowsing";
import { FTC_SECRET, TAKE_FIVE_BANK_DETAILS } from "./rules";
import { AI_BUSY_NOTE } from "./run";
import { ADVICE } from "./patterns";
import { en, type T } from "@/lib/i18n/core";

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
  /** Plain explanations that aren't warning signs: why a check couldn't finish. */
  notes: string[];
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

/** Generated reasons for a phone call or a payment are HoldLine's own words ("You said: …"), so they're translated. Quotes from a message never are. */
function ownWords(q: string, t: T) {
  const m = /^You said: ([\s\S]+)\.$/.exec(q);
  return m ? t("You said: {what}.", { what: t(m[1]) }) : t(q);
}

/** A look-alike reason names the real brand; only the words around it are translated. */
function lookalikeWords(r: string, t: T) {
  const forms: [RegExp, string][] = [
    [/^One or two letters away from "(.+)"\.$/, 'One or two letters away from "{name}".'],
    [/^Spelled to look like "(.+)"\.$/, 'Spelled to look like "{name}".'],
    [/^Uses letters from another alphabet that look like "(.+)"\.$/, 'Uses letters from another alphabet that look like "{name}".'],
  ];
  for (const [re, k] of forms) {
    const m = re.exec(r);
    if (m) return t(k, { name: m[1] });
  }
  return t(r);
}

function reasonFor(f: Finding, t: T, answers: boolean): ReasonView {
  const base = { quote: f.quote ? (answers ? ownWords(f.quote, t) : defangText(f.quote)) : null, source: null, google: null, byAi: false };
  switch (f.kind) {
    case "dangerous_link":
      return {
        ...base,
        text: `${t(THREAT_WORDS[f.threat]?.label ?? "Suspected unsafe site")}. ${t("Google's Safe Browsing list includes this link. Advisory provided by Google.")}`,
        google: { learnMore: THREAT_WORDS[f.threat]?.learnMore ?? SB_ADVISORY_URL },
      };
    case "lookalike":
      return { ...base, text: `${t("This link looks like it's from {org} ({official}), but it isn't.", { org: f.org, official: defang(f.official) })} ${lookalikeWords(f.reason, t)}` };
    case "rule":
      return { ...base, text: t(f.reason), source: f.source, byAi: f.by === "ai" };
    case "pattern":
      return { ...base, text: t(f.name), source: f.source, byAi: f.by === "ai" };
    case "link_trick":
      return { ...base, text: t(f.trick) };
    case "new_domain":
      return {
        ...base,
        text: f.days === 0 ? t("This website was set up today. Brand-new websites are common in scams.") : f.days === 1 ? t("This website was set up 1 day ago. Brand-new websites are common in scams.") : t("This website was set up {days} days ago. Brand-new websites are common in scams.", { days: f.days }),
      };
    case "brand_mention":
      return { ...base, text: t("This link uses the name {org}, but it isn't their main address ({official}). Check on their real website instead.", { org: f.org, official: defang(f.official) }) };
    case "signal":
      return { ...base, text: t(SIGNAL_WORDS[f.signal]), source: SIGNAL_SOURCE[f.signal] ?? null, byAi: f.by === "ai" };
    case "injection":
      return { ...base, text: t("It has words aimed at tricking checking tools like this one. Genuine messages don't do that.") };
    case "possible_rule":
      return { ...base, text: `${t("It may be asking for something real organisations don't ask for.")} ${t(f.reason)}` };
    case "screenshot_only":
      return { ...base, quote: null, text: t("We could only read your picture with AI, so we can't be sure we saw everything in it. If you can, paste the words too.") };
    case "call":
      return { ...base, text: ownWords(f.quote, t), quote: null };
  }
}

/** What the reasons came from: a message (or picture), or answers about a call or a payment. */
export type CheckKind = "message" | "call" | "payment";

function actionFor(d: Decision, t: T, kind: CheckKind = "message"): CheckView["action"] {
  if (d.result === "incomplete")
    return {
      title: t("Try again in a few minutes, or ask someone you trust."),
      detail: t("Part of this check didn't run, so we can't tell you either way. There's no need to rush: real organisations won't mind you taking time to check."),
    };
  // Advice that fits what was found comes first: ring family on the old number, look at the statement…
  if (d.advice && d.result !== "nothing_found") {
    const a = ADVICE[d.advice];
    return { title: t(a.title), detail: t(kind !== "message" && a.spoken ? a.spoken : a.detail) };
  }
  if (kind === "call" && d.result === "stop")
    return {
      title: t("Hang up, and don't call back on a number they gave you."),
      detail: t("If you're worried it might be real, call them yourself on a number you found, such as the one on the back of your card. Wait five minutes or use a different phone first."),
    };
  if (kind === "call" && d.result === "check_first")
    return {
      title: t("Call them back yourself before you do anything."),
      detail: t("Use a number you found yourself, such as the one on the back of your card or on a letter, not one they gave you."),
    };
  // A payment has no message: advice about the payment itself.
  if (kind === "payment" && d.result === "stop")
    return {
      title: t("Don't pay. Talk to someone you trust first."),
      detail: t("If you want to check it's real, contact them yourself, using a number or website you found, not one they gave you. If you've already paid, call your bank now on the number on the back of your card."),
    };
  if (kind === "payment" && d.result === "check_first")
    return {
      title: t("Check before you pay."),
      detail: t("Contact the person or company yourself, using a number or website you found, not one they gave you. If you're paying new account details, confirm them on a number you already had."),
    };
  const site = d.reasons.find((r) => r.kind === "lookalike" || r.kind === "brand_mention");
  const typed = site && "official" in site && site.official.includes(".") ? defang(site.official).replace(/\[\.\]/g, ".") : null;
  if (d.result === "stop")
    return {
      title: t("Don't reply, and don't use any link or number in it."),
      detail: typed
        ? t("If you're worried it might be real, contact them another way: type {site} into your browser yourself, or call the number on the back of your card. Then you can delete it.", { site: typed })
        : t("If you're worried it might be real, contact them another way: use a number or website you find yourself, or call the number on the back of your card. Then you can delete it."),
    };
  if (d.result === "check_first")
    return {
      title: t("Contact them another way before you do anything."),
      detail: typed
        ? t("Don't use the links or numbers in the message. Type {site} into your browser yourself, or call the number on the back of your card or on a letter you already have.", { site: typed })
        : t("Don't use the links or numbers in the message. Use a number or website you find yourself, or call the number on the back of your card or on a letter you already have."),
    };
  return { title: t("If you're still unsure, ask someone you trust."), detail: t("A second opinion is always fine. Real organisations won't mind you checking.") };
}

/** `kind`: "call" or "payment" when the reasons came from answers to questions, not from a message. */
export function present(d: Decision & { screenshotText?: string | null }, t: T = en, kind: CheckKind | boolean = "message"): CheckView {
  // `true` is the older way of saying "from answers" (a call).
  const k: CheckKind = kind === true ? "call" : kind === false ? "message" : kind;
  const answers = k !== "message";
  const reasons = d.reasons.map((f) => reasonFor(f, t, answers));
  const failed = d.checks.filter((c) => c.status === "failed");
  const notes: string[] = [];
  // Why the check didn't finish. Not a warning sign, so it's said plainly, apart from the reasons.
  // A picture we couldn't read comes first: the person needs to do something about it.
  if (failed.some((c) => c.id === "screenshots")) notes.push(t("We couldn't read your picture. Please type or paste the words from it, then check again."));
  else if (failed.length)
    notes.push(
      failed.some((c) => c.note === AI_BUSY_NOTE)
        ? t("We didn't use the AI for this check, because a lot of checks came from your internet connection in the last hour. Everything else was checked. The list below says more.")
        : d.result === "incomplete"
          ? t("Some of our checks didn't run. The ones that did found nothing, but that isn't enough to say either way. The list below shows which.")
          : t("Some of our checks didn't run, so this answer is less certain. The list below shows which."),
    );
  const action = actionFor(d, t, k);
  const heading = d.couldntCheckAll && d.result !== "incomplete" ? `${t(d.heading)} ${t("We couldn't check everything.")}` : t(d.heading);
  return {
    result: d.result,
    heading,
    couldntCheckAll: d.couldntCheckAll,
    reasons,
    action,
    checks: d.checks.map((c) => ({ ...c, label: t(c.label), note: c.note ? t(c.note) : c.note })),
    fromScreenshot: Boolean(d.screenshotText),
    notes,
    readAloud: [heading, ...reasons.map((r) => r.text), ...notes, action.title, action.detail].join(" "),
  };
}
