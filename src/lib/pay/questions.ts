import { decide, type CheckLog, type Decision, type Finding } from "@/lib/check/decide";
import { en, type T } from "@/lib/i18n/core";
import { RULES, type RuleId } from "@/lib/check/rules";
import { matchPatterns, type Action, type CheckedAction, type Sender, type Situation } from "@/lib/check/patterns";

/**
 * "I'm about to pay someone": one question per screen, then up to four follow-ups chosen by code.
 * No AI. The answers are the person's own words, so quotes read "You said: …".
 * Works for any bank and any country: nothing here depends on a bank or a currency.
 */

export const NOT_SURE = "not_sure" as const;

export const PAYEE = ["family_or_friend", "met_online", "company", "bank_or_police", "investment", "own_account", "not_sure"] as const;
export const METHOD = ["bank_transfer", "payment_app", "card", "cash_or_card_handover", "gift_cards", "crypto_or_transfer_service", "cheque", "not_sure"] as const;
export const PURPOSE = ["bill_or_work", "rent_or_deposit", "buying", "help_someone", "gift_or_loan", "keep_money_safe", "fee_to_receive", "investment", "tax_fine_or_bail", "fix_computer_or_account", "not_sure"] as const;
export const ASKER = ["my_idea", "payee", "bank_police_or_government", "someone_else", "not_sure"] as const;
export const YNU = ["yes", "no", "not_sure"] as const;

export type Payee = (typeof PAYEE)[number];
export type Method = (typeof METHOD)[number];
export type Purpose = (typeof PURPOSE)[number];
export type Asker = (typeof ASKER)[number];
export type Ynu = (typeof YNU)[number];

export const FOLLOW_UPS = ["contactedFirst", "gaveDetails", "detailsChanged", "secret", "lieToBank", "onPhone", "metInPerson"] as const;
export type FollowUp = (typeof FOLLOW_UPS)[number];

export type PayAnswers = {
  payee: Payee;
  amount: string; // As typed, e.g. "£250". "" if not sure. Never sent anywhere but the person's own ask.
  method: Method;
  purpose: Purpose;
  asker: Asker;
  website: string; // A website they were given, or "".
} & Partial<Record<FollowUp, Ynu>>;

export const PAYEE_LABELS: Record<Payee, string> = {
  family_or_friend: "Someone in my family, or a friend",
  met_online: "Someone I know from the internet or the phone, but haven't met",
  company: "A company, shop, landlord or tradesperson",
  bank_or_police: "My bank, the police or a government office",
  investment: "An investment or trading company",
  own_account: "Another account of my own",
  not_sure: "I'm not sure",
};
export const METHOD_LABELS: Record<Method, string> = {
  bank_transfer: "A bank transfer",
  payment_app: "A payment app, such as PayPal, Zelle, Venmo or UPI",
  card: "My card, online or in a shop",
  cash_or_card_handover: "Cash or my bank card, handed to someone",
  gift_cards: "Gift cards or vouchers",
  crypto_or_transfer_service: "Crypto, a Bitcoin machine, Western Union or MoneyGram",
  cheque: "A cheque",
  not_sure: "I'm not sure",
};
export const PURPOSE_LABELS: Record<Purpose, string> = {
  bill_or_work: "A bill, an invoice or work done",
  rent_or_deposit: "Rent or a deposit",
  buying: "Something I'm buying",
  help_someone: "To help someone who is in trouble",
  gift_or_loan: "A gift or a loan to someone I know",
  keep_money_safe: "To keep my money safe",
  fee_to_receive: "A fee to get a prize, refund, loan, parcel or job",
  investment: "An investment",
  tax_fine_or_bail: "A tax, a fine or bail",
  fix_computer_or_account: "To fix my computer, phone or an account",
  not_sure: "I'm not sure",
};
export const ASKER_LABELS: Record<Asker, string> = {
  my_idea: "Nobody. It was my own idea",
  payee: "The person or company I'm paying",
  bank_police_or_government: "Someone who said they were from my bank, the police or the government",
  someone_else: "Someone else",
  not_sure: "I'm not sure",
};
export const FOLLOW_UP_QUESTIONS: Record<FollowUp, string> = {
  contactedFirst: "Did they get in touch with you first?",
  gaveDetails: "Did they give you the account details to pay into?",
  detailsChanged: "Have the account details changed recently, or are they different from last time?",
  secret: "Did they ask you to keep it secret?",
  lieToBank: "Did they tell you what to say if your bank asks about it, or to give your bank a reason that isn't true?",
  onPhone: "Are they on the phone or messaging you right now?",
  metInPerson: "Have you met them in person?",
};

export const MAX_FOLLOW_UPS = 5;

/**
 * The next follow-up, chosen from what's been answered so far, or null when done.
 * Order: what most often changes the result first. At most four.
 */
export function nextFollowUp(a: Partial<PayAnswers>): FollowUp | null {
  const asked = FOLLOW_UPS.filter((k) => a[k] !== undefined).length;
  if (asked >= MAX_FOLLOW_UPS) return null;
  const transfer = a.method === "bank_transfer" || a.method === "payment_app" || a.method === "not_sure";
  const wanted: FollowUp[] = [];
  // Someone else wanted this payment: the strongest questions are about them.
  if (a.asker !== "my_idea" && a.payee !== "own_account") wanted.push("onPhone", "secret", "lieToBank");
  else if (a.asker !== "my_idea") wanted.push("secret", "lieToBank");
  else wanted.push("secret");
  if (a.payee === "met_online" || a.payee === "investment" || (a.payee === "not_sure" && a.asker !== "my_idea")) wanted.push("metInPerson");
  if (transfer && a.payee !== "own_account") {
    wanted.push("gaveDetails");
    if (a.gaveDetails !== "no" && a.gaveDetails !== undefined) wanted.push("detailsChanged");
    else if (a.purpose === "bill_or_work" || a.purpose === "rent_or_deposit") wanted.push("detailsChanged");
  }
  if (a.asker !== "my_idea") wanted.push("contactedFirst");
  return wanted.find((k) => a[k] === undefined) ?? null;
}

/* ---------- Comparing the answers ---------- */

const said = (what: string) => `You said: ${what}.`;
const rule = (id: RuleId, quote: string): Finding => {
  const r = RULES.find((x) => x.id === id)!;
  return { level: "stop", kind: "rule", quote, ruleId: id, reason: r.reason, source: r.source, by: "code" };
};

const SENDER: Record<Payee, Sender> = {
  family_or_friend: "family_or_friend",
  met_online: "stranger",
  company: "company",
  bank_or_police: "bank",
  investment: "investment_contact",
  own_account: "unclear",
  not_sure: "unclear",
};
const SITUATION: Record<Purpose, Situation> = {
  bill_or_work: "other",
  rent_or_deposit: "other",
  buying: "other",
  help_someone: "emergency_or_favour",
  gift_or_loan: "other",
  keep_money_safe: "account_problem",
  fee_to_receive: "unexpected_money",
  investment: "investment_or_pension_offer",
  tax_fine_or_bail: "other",
  fix_computer_or_account: "account_problem",
  not_sure: "other",
};

/** The payment as facts for the shared pattern table. */
function actionsFor(a: PayAnswers): CheckedAction[] {
  const out: { what: Action; quote: string; words?: boolean }[] = [];
  const someoneAsked = a.asker !== "my_idea";
  const family = a.payee === "family_or_friend";
  // A gift card you chose for a grandchild is a present. Gift cards anyone else asks for are a payment method no real organisation uses.
  if (a.method === "gift_cards" && (someoneAsked || !family)) out.push({ what: "buy_gift_cards", quote: said("you're paying with gift cards or vouchers"), words: !family });
  if (a.method === "crypto_or_transfer_service" && someoneAsked) out.push({ what: "pay_crypto", quote: said("you were asked to pay with crypto or a money transfer service") });
  // Moving your own savings to your own account, on your own idea, is just saving.
  if (a.purpose === "keep_money_safe" && (someoneAsked || a.payee !== "own_account")) out.push({ what: "move_money_to_protect_it", quote: said("the money is being moved to keep it safe") });
  if (a.purpose === "fee_to_receive") out.push({ what: "pay_fee_to_get_money", quote: said("it's a fee to get a prize, refund, loan, parcel or job") });
  if (a.method === "cash_or_card_handover") out.push({ what: "hand_over_card_or_cash", quote: said("cash or your bank card is being handed to someone") });
  out.push({ what: "send_money", quote: said(`you're paying ${PAYEE_LABELS[a.payee].toLowerCase()}`) });
  return out.map((x) => ({ what: x.what, quote: x.quote, direction: "asks_reader" as const, words: x.words ?? true }));
}

/**
 * Every finding from the answers alone. Links are checked separately (they need the network)
 * and passed in. Never accuses: reasons describe what the person said and what real organisations say.
 */
export function payFindings(a: PayAnswers): Finding[] {
  const f: Finding[] = [];
  const orgAsked = a.asker === "bank_police_or_government" || a.payee === "bank_or_police";
  const someoneAsked = a.asker !== "my_idea";
  const signals = new Set<string>();
  if (a.secret === "yes") signals.add("secrecy");
  // Family asking for money is normal. New account details, or being kept on the phone, is how a copied voice or new number works.
  if (a.payee === "family_or_friend" && someoneAsked && (a.onPhone === "yes" || a.detailsChanged === "yes" || (a.gaveDetails === "yes" && a.purpose === "help_someone")))
    signals.add("family_emergency");

  // The person paying is the one who knows who asked: a bank or police caller makes the sender a bank.
  const sender: Sender = orgAsked ? "bank" : SENDER[a.payee];
  // An investment you chose yourself isn't someone offering returns.
  const situation: Situation = !someoneAsked && a.purpose === "investment" ? "other" : SITUATION[a.purpose];
  const hits = matchPatterns({
    sender,
    situation,
    actions: actionsFor(a),
    officialLinksOnly: false,
    hasLinks: Boolean(a.website.trim()),
    signals,
    situationQuote: situation === "other" ? null : said(PURPOSE_LABELS[a.purpose].toLowerCase()),
    suppliedCode: false,
  });
  for (const h of hits)
    f.push({ level: h.result, kind: "pattern", quote: h.quote, pattern: h.pattern.id, name: h.pattern.name, source: h.pattern.source, advice: h.pattern.advice, by: "call" });

  // Someone from the police or government asking for a fine or bail is the arrest rule.
  if (a.asker === "bank_police_or_government" && a.purpose === "tax_fine_or_bail" && (a.onPhone === "yes" || a.secret === "yes"))
    f.push(rule("arrest_and_pay", said("someone from the police or government asked you to pay a fine or bail")));

  // Someone you haven't met. The pattern table covers wrong-number friendships; this covers any stranger asking for money.
  if ((a.payee === "met_online" || a.payee === "investment") && a.metInPerson === "no" && !hits.some((h) => h.pattern.id === "new_friend"))
    f.push({ level: "check_first", kind: "signal", quote: said("you haven't met them in person"), signal: a.payee === "investment" ? "investment" : "romance", by: "code" });
  if (a.purpose === "investment" && a.contactedFirst === "yes" && !hits.some((h) => h.pattern.id === "recovery_or_investment"))
    f.push({ level: "check_first", kind: "signal", quote: said("an investment, and they got in touch with you first"), signal: "investment", by: "code" });
  if (a.detailsChanged === "yes") f.push({ level: "check_first", kind: "signal", quote: said("the account details changed recently"), signal: "new_bank_details", by: "code" });
  if (a.secret === "yes") f.push({ level: "check_first", kind: "signal", quote: said("they asked you to keep it secret"), signal: "secrecy", by: "code" });
  // Being coached on what to tell the bank is a scam, whoever it is (FTC).
  if (a.lieToBank === "yes") f.push(rule("lie_to_bank", said("they told you what to say to your bank, or to give it a reason that isn't true")));
  if (a.onPhone === "yes" && someoneAsked)
    f.push({ level: "check_first", kind: "call", quote: "You said they're on the phone or messaging you now. People who stay on the line while you pay stop you checking with anyone else.", signal: "stay_on_line" });
  if (a.purpose === "fix_computer_or_account" && someoneAsked)
    f.push({ level: "check_first", kind: "call", quote: said("it's to fix your computer, phone or an account, and someone else asked you to pay"), signal: "asked_to_pay" });
  if (a.contactedFirst === "yes" && someoneAsked && !f.length)
    f.push({ level: "check_first", kind: "call", quote: "You said they got in touch with you first, so you can't be sure who they are.", signal: "they_called_first" });
  // "I'm not sure" is fine. Several of them mean it's worth a second opinion before paying.
  const unsure = [a.payee, a.method, a.purpose, a.asker, ...FOLLOW_UPS.map((k) => a[k])].filter((x) => x === NOT_SURE).length;
  if (unsure >= 2 && !f.length)
    f.push({ level: "check_first", kind: "call", quote: "You weren't sure about some of the answers. That's fine. It's worth checking with someone before paying.", signal: "asked_to_pay" });
  return f;
}

export const PAY_CHECK_LABEL = "Your answers, compared with each other and with what real organisations say they never ask";

/** The result, from the answers and the link findings. The only place a payment's result is chosen. */
export function decidePayment(a: PayAnswers, links: { findings: Finding[]; checks: CheckLog[] } = { findings: [], checks: [] }): Decision {
  const f = [...payFindings(a), ...links.findings];
  return decide(f, [{ id: "pay_rules", label: PAY_CHECK_LABEL, status: f.length ? "found" : "nothing" }, ...links.checks]);
}

/** A short summary for "Ask my person". Their own answers, in plain words; the amount only if they typed one. */
export function paySummary(a: PayAnswers, t: T = en): string {
  const yn = (v: Ynu | undefined) => t(v === "yes" ? "Yes" : v === "no" ? "No" : "Not sure");
  const lines = [
    `${t("Paying:")} ${t(PAYEE_LABELS[a.payee])}`,
    `${t("How much:")} ${a.amount.trim() || t("Not sure")}`,
    `${t("How:")} ${t(METHOD_LABELS[a.method])}`,
    `${t("What for:")} ${t(PURPOSE_LABELS[a.purpose])}`,
    `${t("Who asked:")} ${t(ASKER_LABELS[a.asker])}`,
  ];
  if (a.website.trim()) lines.push(`${t("Website:")} ${a.website.trim()}`);
  for (const k of FOLLOW_UPS) if (a[k]) lines.push(`${t(FOLLOW_UP_QUESTIONS[k])} ${yn(a[k])}`);
  return lines.join("\n");
}

/** A website as typed ("shop.example/pay"), made into a link the checker can read. It's never opened. */
export function websiteForCheck(w: string): string {
  const t = w.trim().slice(0, 500);
  if (!t) return "";
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t.replace(/^\/+/, "")}`;
}
