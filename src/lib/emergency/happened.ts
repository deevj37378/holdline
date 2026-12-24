/**
 * "It already happened": help for any attack, chosen and ordered by code. No AI, no sign-in.
 *
 * Every step's advice comes from an official page read on `checkedOn` (rule: protection
 * steps only from what was read on the official page). Where a page didn't say something,
 * the step doesn't say it: for example no page we could read advised "turn off the internet",
 * so the remote-access step removes the app instead, as Microsoft's page says.
 */
import { FTC_SCAMMED, getPack, type Contact, type CountryCode, type Source } from "./packs";
import { bankScript, METHOD_LABELS, PAYMENT_METHODS, type PaymentMethod } from "./plan";
import { en, type T } from "@/lib/i18n/core";

export const HAPPENED = [
  "paid",
  "clicked_link",
  "gave_password",
  "gave_code",
  "gave_card",
  "gave_id",
  "remote_access",
  "installed_app",
  "account_taken",
  "number_taken",
  "not_sure",
] as const;
export type Happened = (typeof HAPPENED)[number];

export const HAPPENED_LABELS: Record<Happened, string> = {
  paid: "I paid, or sent money",
  clicked_link: "I clicked a link",
  gave_password: "I gave a password",
  gave_code: "I gave a code sent to my phone",
  gave_card: "I gave my card details",
  gave_id: "I gave an ID document or number",
  remote_access: "I let someone into my computer or phone",
  installed_app: "I installed an app they asked me to",
  account_taken: "My email or social media account was taken over",
  number_taken: "My phone lost signal, or my number was taken",
  not_sure: "I'm not sure",
};

export { PAYMENT_METHODS, METHOD_LABELS, type PaymentMethod };

/* ---------- Sources, read on the official page ---------- */

const D = "2026-12-23";
const TAKE_FIVE: Source = { url: "https://www.takefive-stopfraud.org.uk/protect-yourself/courier-fraud/", title: "Take Five to Stop Fraud: Courier fraud", checkedOn: D };
const FTC_HACKED: Source = { url: "https://consumer.ftc.gov/articles/how-recover-your-hacked-email-or-social-media-account", title: "FTC: How To Recover Your Hacked Email or Social Media Account", checkedOn: D };
const FTC_SIM: Source = { url: "https://consumer.ftc.gov/consumer-alerts/2019/10/sim-swap-scams-how-protect-yourself", title: "FTC: SIM Swap Scams: How to Protect Yourself", checkedOn: D };
const FTC_RECOVERY: Source = { url: "https://consumer.ftc.gov/articles/refund-and-recovery-scams", title: "FTC: Refund and Recovery Scams", checkedOn: D };
const MICROSOFT: Source = {
  url: "https://support.microsoft.com/en-us/windows/protect-yourself-from-tech-support-scams-2ebf91bd-f94c-2a8a-e541-f5c800d18435",
  title: "Microsoft Support: Protect yourself from online scams and attacks",
  checkedOn: D,
};
const NCSC_HACKED: Source = { url: "https://www.ncsc.gov.uk/guidance/recovering-a-hacked-account", title: "NCSC (UK): Recovering a hacked account", checkedOn: D };
const FTC_SCAMMED_23: Source = { ...FTC_SCAMMED, checkedOn: D };

/* ---------- Steps ---------- */

export type StepId =
  | "end_call"
  | "contact_provider"
  | "remove_app"
  | "phone_company"
  | "email_password"
  | "other_passwords"
  | "check_accounts"
  | "identity"
  | "tell_contacts"
  | "keep_evidence"
  | "report"
  | "recovery_warning";

export type HelpStep = {
  id: StepId;
  title: string;
  detail: string[];
  /** "I can't do this": another way, from the same official pages. */
  otherWay: string[];
  contacts: Contact[];
  sources: Source[];
  /** For the bank step: what to say. */
  script?: string;
};

export type HappenedInput = {
  country: CountryCode;
  happened: Happened[];
  /** Only asked when they paid. */
  method?: PaymentMethod;
  caller?: "self" | "relative";
};

/** Urgency order: stop it continuing, then stop the money, then lock accounts, then records and reports. */
const ORDER: StepId[] = [
  "end_call",
  "contact_provider",
  "remove_app",
  "phone_company",
  "email_password",
  "other_passwords",
  "check_accounts",
  "identity",
  "tell_contacts",
  "keep_evidence",
  "report",
  "recovery_warning",
];

const PROVIDER: Record<PaymentMethod, { title: string; detail: string[] }> = {
  bank_transfer: { title: "Call your bank now", detail: ["Report it to your bank immediately.", "Ask them to reverse the payment and refund your money."] },
  upi: { title: "Call your bank now", detail: ["Report it to your bank immediately.", "Ask them to reverse the payment and refund your money."] },
  card: { title: "Call your bank or card company now", detail: ["Use the number on the back of the card. Report it immediately.", "Ask them to refund your money."] },
  money_transfer_service: {
    title: "Call the money transfer company now",
    detail: ["Report it to the company immediately.", "Tell them a scammer tricked you into sending money.", "Ask them to refund your money."],
  },
  gift_card: {
    title: "Call the gift card company now",
    detail: [
      "Use the number on the back of the card.",
      "Tell them that a scammer tricked you into giving them the card number and PIN.",
      "Ask them to refund your money. Keep the gift card and the receipt.",
    ],
  },
  crypto: {
    title: "Contact the crypto exchange or ATM operator now",
    detail: ["Tell them it was a fraudulent transaction.", "Ask them to reverse the transaction and refund your money."],
  },
  cash_or_courier: {
    title: "Call your bank now",
    detail: ["Tell them cash or a card was handed over because of a scam.", "If someone is coming to collect more, don't open the door. Call the police on your emergency number."],
  },
  not_sure: { title: "Call your bank now", detail: ["Report it to your bank immediately.", "Ask them to reverse the payment and refund your money."] },
};

const BANK_ROUTE = "Use a number you know is genuine: the one on the back of your card, or in your banking app. Never one the caller gave you.";

/**
 * The steps, in order, with duplicates merged: a card given and a card payment are one call;
 * a password and a code given are one "change your email password" step.
 */
export function buildHelp(input: HappenedInput, t: T = en): HelpStep[] {
  const h = new Set(input.happened.length ? input.happened : (["not_sure"] as Happened[]));
  const unsure = h.has("not_sure");
  const pack = getPack(input.country);
  const steps = new Map<StepId, HelpStep>();
  const add = (s: HelpStep) => {
    if (!steps.has(s.id)) steps.set(s.id, s);
  };

  // 1. Stop it continuing.
  add({
    id: "end_call",
    title: "If you're still on a call or chat with them, end it",
    detail: ["End the call. Do not call back using a number the caller has given you.", "A genuine organisation won't mind if you call them back."],
    otherWay: ["Put the phone down and walk away from it. You don't have to say anything."],
    contacts: [],
    sources: [TAKE_FIVE],
  });

  // 2. The money, and anything that reaches it: a payment, card details, or a code or password that may open the bank account.
  const moneyAtRisk = h.has("paid") || h.has("gave_card") || h.has("gave_code") || h.has("remote_access") || unsure;
  if (moneyAtRisk) {
    const method: PaymentMethod = h.has("paid") ? (input.method ?? "not_sure") : h.has("gave_card") ? "card" : "not_sure";
    const p = PROVIDER[method];
    const bankLike = ["bank_transfer", "upi", "card", "cash_or_courier", "not_sure"].includes(method);
    const extra: string[] = [];
    if (!h.has("paid") && h.has("gave_card")) extra.push("Tell them you gave your card details to someone you don't trust, and ask them to stop the card.");
    if (!h.has("paid") && (h.has("gave_code") || h.has("remote_access"))) extra.push("Tell them someone may be able to get into your account, and ask them to check it.");
    add({
      id: "contact_provider",
      title: h.has("paid") || h.has("gave_card") ? p.title : "Call your bank now",
      detail: [...(h.has("paid") ? p.detail : []), ...extra, BANK_ROUTE],
      otherWay: ["Contact your bank using your banking app instead of calling.", "If you can't call, ask someone you trust to sit with you while you call on speaker."],
      contacts: bankLike && pack?.bankHelp ? [pack.bankHelp] : [],
      sources: [FTC_SCAMMED_23, TAKE_FIVE, ...(bankLike && pack?.bankHelp ? [pack.bankHelp.source] : [])],
      script: bankLike
        ? bankScript({ country: input.country, method, when: "last_24_hours", accessOnly: !h.has("paid"), remoteAccess: h.has("remote_access") || h.has("installed_app") ? "yes" : "no", caller: input.caller }, t)
        : undefined,
    });
  }

  // 3. The device.
  if (h.has("remote_access") || h.has("installed_app") || h.has("clicked_link") || unsure)
    add({
      id: "remove_app",
      title: h.has("remote_access") || h.has("installed_app") ? "Remove the app they asked you to install" : "Check the device you used",
      detail: [
        ...(h.has("remote_access") || h.has("installed_app") ? ["Remove apps the scammer asked you to install."] : []),
        "Update your security software, then run a scan and delete anything it finds.",
        ...(h.has("remote_access") ? ["If strange things keep happening, think about resetting the device."] : []),
      ],
      otherWay: ["Ask the company that made the device for help, or a friend or family member who knows about computers."],
      contacts: [],
      sources: [MICROSOFT, FTC_SCAMMED_23],
    });

  // 4. The phone number: needed to get codes back.
  if (h.has("number_taken"))
    add({
      id: "phone_company",
      title: "Call your phone company from another phone",
      detail: [
        "If your phone suddenly has no signal, no texts and no calls, someone may have moved your number.",
        "Contact your phone company immediately to take back control of your number.",
        "Once your number works again, change your passwords.",
      ],
      otherWay: ["Go to one of the phone company's own shops in person."],
      contacts: [],
      sources: [FTC_SIM],
    });

  // 5. Email first: it resets every other password.
  if (h.has("gave_password") || h.has("gave_code") || h.has("account_taken") || h.has("remote_access") || h.has("number_taken") || unsure)
    add({
      id: "email_password",
      title: "Change your email password, from a different device",
      detail: [
        "Use a different phone or computer if you can, in case this one has been tampered with.",
        "Change your account password. Make it hard to guess.",
        "Sign out of all devices.",
        "Turn on two-step sign-in (also called two-factor authentication).",
        "Check that the recovery email and phone number are yours, and delete any forwarding rules you didn't set up.",
      ],
      otherWay: ["If you can't sign in, follow the email provider's own account recovery steps.", "Ask someone you trust to help, sitting next to you."],
      contacts: [],
      sources: [FTC_HACKED, NCSC_HACKED],
    });

  if (h.has("gave_password") || h.has("remote_access") || h.has("number_taken"))
    add({
      id: "other_passwords",
      title: "Change other passwords that might be affected",
      detail: ["Change any password you shared, and any account that uses the same password.", "Turn on two-step sign-in where you can."],
      otherWay: ["Start with your bank and your email. The rest can wait until someone can help you."],
      contacts: [],
      sources: [NCSC_HACKED, MICROSOFT],
    });

  if (h.has("gave_card") || h.has("gave_id") || h.has("number_taken") || h.has("gave_code"))
    add({
      id: "check_accounts",
      title: "Check your accounts for anything you don't recognise",
      detail: ["Check your credit card, bank and other financial accounts for charges or changes you didn't make.", "If you see any, report them to the company."],
      otherWay: ["Ask your bank to go through recent payments with you on the phone."],
      contacts: [],
      sources: [FTC_SIM],
    });

  if (h.has("gave_id"))
    add({
      id: "identity",
      title: "Protect your identity",
      detail:
        input.country === "US"
          ? ["If you gave your Social Security number, go to IdentityTheft.gov to report it and get a recovery plan.", "If it hasn't been used, or you aren't sure, follow the steps at IdentityTheft.gov/databreach."]
          : ["Tell your bank, and the organisation that issued the document, that someone else may have it."],
      otherWay: ["Ask someone you trust to do this with you."],
      contacts: input.country === "US" ? [{ id: "us-idtheft", label: "IdentityTheft.gov (Federal Trade Commission)", url: "https://www.identitytheft.gov/", source: FTC_SCAMMED_23 }] : [],
      sources: input.country === "US" ? [FTC_SCAMMED_23] : [],
    });

  if (h.has("account_taken"))
    add({
      id: "tell_contacts",
      title: "Tell your friends and family",
      detail: ["Send a quick message to say your account was taken.", "Tell them not to click links in messages from you, and to ignore requests for help or money."],
      otherWay: ["Ask one family member to pass the message on for you."],
      contacts: [],
      sources: [FTC_HACKED],
    });

  // 6. Records and reports.
  add({
    id: "keep_evidence",
    title: "Keep the evidence",
    detail: ["Don't delete messages, call logs, emails or receipts, even if they're embarrassing.", "Write down the times, the numbers used, the names given and any amounts."],
    otherWay: ["Take a photo of the screen with another phone."],
    contacts: [],
    sources: [],
  });
  add({
    id: "report",
    title: "Report it",
    detail: pack
      ? [...pack.regionNotes, "Reporting helps your bank and the police. It doesn't promise you'll get money back."]
      : ["Report it to your local police on their non-emergency number, and to your country's official fraud reporting service.", "Search for your government's official site yourself rather than following links in messages."],
    otherWay: ["This can wait a day. The bank and your accounts come first."],
    contacts: pack ? pack.report : [],
    sources: pack ? pack.report.map((c) => c.source) : [],
  });
  add({
    id: "recovery_warning",
    title: "Watch out for people offering to get your money back",
    detail: [
      "After a scam, people are often contacted by someone who says they can recover the money for a fee.",
      "Don't trust anyone who contacts you offering this. Never pay upfront for a refund or help with a refund.",
      "Real help comes from your bank and the police.",
    ],
    otherWay: ["If someone contacts you about it, check with someone you trust before replying."],
    contacts: pack ? pack.support : [],
    sources: [FTC_RECOVERY, ...(pack?.support.map((c) => c.source) ?? [])],
  });

  // Everything shown is HoldLine's own wording of the official advice, so it's translated; names, numbers and addresses aren't.
  return ORDER.filter((id) => steps.has(id))
    .map((id) => steps.get(id)!)
    .map((x) => ({
      ...x,
      title: t(x.title),
      detail: x.detail.map((d) => t(d)),
      otherWay: x.otherWay.map((d) => t(d)),
      contacts: x.contacts.map((c) => ({ ...c, label: t(c.label), note: c.note ? t(c.note) : c.note })),
    }));
}

/* ---------- Progress, kept on this device only ---------- */

export type StepState = "done" | "cant";
export type Progress = { v: 1; country?: CountryCode; happened: Happened[]; method?: PaymentMethod; startedAt?: string; steps: Partial<Record<StepId, { state: StepState; at: string }>> };

/** For the recovery file: what was done and when, in the order of the steps. */
export function stepsTaken(steps: HelpStep[], p: Progress): { title: string; state: StepState; at: string }[] {
  return steps.flatMap((s) => {
    const x = p.steps[s.id];
    return x ? [{ title: s.title, state: x.state, at: x.at }] : [];
  });
}

/** Reads saved progress defensively: it lives in the browser, so anything could be there. */
export function parseProgress(raw: string | null): Progress | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw);
    if (j?.v !== 1 || !Array.isArray(j.happened)) return null;
    const happened = j.happened.filter((x: unknown): x is Happened => (HAPPENED as readonly unknown[]).includes(x));
    const steps: Progress["steps"] = {};
    for (const id of ORDER) {
      const s = j.steps?.[id];
      if (s && (s.state === "done" || s.state === "cant") && typeof s.at === "string") steps[id] = { state: s.state, at: s.at.slice(0, 40) };
    }
    const method = (PAYMENT_METHODS as readonly unknown[]).includes(j.method) ? (j.method as PaymentMethod) : undefined;
    const startedAt = typeof j.startedAt === "string" && !Number.isNaN(Date.parse(j.startedAt)) ? j.startedAt.slice(0, 40) : undefined;
    return { v: 1, country: j.country, happened, method, startedAt, steps };
  } catch {
    return null;
  }
}
