import { FTC_SCAMMED, getPack, type Contact, type CountryCode, type Source } from "./packs";

export const PAYMENT_METHODS = [
  "bank_transfer",
  "upi",
  "card",
  "money_transfer_service",
  "gift_card",
  "crypto",
  "cash_or_courier",
  "not_sure",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const WHEN_OPTIONS = ["about_to_pay", "last_24_hours", "last_week", "longer_ago"] as const;
export type When = (typeof WHEN_OPTIONS)[number];

export const REMOTE_OPTIONS = ["yes", "no", "not_sure"] as const;
export type Remote = (typeof REMOTE_OPTIONS)[number];

export type EmergencyInput = {
  country: CountryCode;
  method: PaymentMethod;
  when: When;
  remoteAccess: Remote;
  /** Who will speak to the bank. Banks usually need the account holder on the call. */
  caller?: "self" | "relative";
};

export type Step = {
  id: "pause" | "contact_provider" | "stop_remote" | "keep_evidence" | "report" | "watch_for_followups";
  title: string;
  detail: string[];
  contacts: Contact[];
  sources: Source[];
};

export type EmergencyPlan = {
  emergencyNumber?: string;
  steps: Step[];
  bankScript: string;
  urgencyNote: string;
};

export const METHOD_LABELS: Record<PaymentMethod, string> = {
  bank_transfer: "Bank transfer",
  upi: "UPI or another instant payment app",
  card: "Debit or credit card",
  money_transfer_service: "Money transfer service (e.g. a wire transfer company)",
  gift_card: "Gift cards",
  crypto: "Cryptocurrency or a crypto ATM",
  cash_or_courier: "Cash, or a courier collected something",
  not_sure: "Not sure",
};

const PROVIDER_WORDS: Record<PaymentMethod, string> = {
  bank_transfer: "the bank",
  upi: "the bank",
  card: "the bank or card company",
  money_transfer_service: "the money transfer company",
  gift_card: "the gift card company",
  crypto: "the crypto exchange or ATM operator",
  cash_or_courier: "the bank",
  not_sure: "the bank",
};

/** Per-method first action. Wording follows FTC guidance (source below). */
function providerDetail(method: PaymentMethod): string[] {
  switch (method) {
    case "gift_card":
      return [
        "Call the company that issued the gift card. Use the number on the back of the card.",
        "Say a scammer tricked you into giving them the card number and PIN, and ask for a refund.",
        "Keep the cards and receipts.",
      ];
    case "crypto":
      return [
        "Contact the crypto exchange or ATM operator now.",
        "Say it was a fraudulent transaction and ask them to reverse it.",
      ];
    case "money_transfer_service":
      return [
        "Contact the money transfer company now.",
        "Say a scammer tricked you into sending money, and ask for a refund.",
      ];
    case "cash_or_courier":
      return [
        "Call the bank on the number on the back of the card. Tell them cash was withdrawn because of a scam.",
        "If a courier is due to collect more, do not hand anything over. Call the police on the emergency number.",
      ];
    case "card":
      return [
        "Call the bank on the number printed on the back of the card. Ask them to stop the card and dispute the payment.",
      ];
    case "bank_transfer":
    case "upi":
    case "not_sure":
      return [
        "Call the bank on the number printed on the back of the card, or one from the bank's official website.",
        "Ask them to stop or reverse the payment, and to flag the account.",
      ];
  }
}

export function buildPlan(input: EmergencyInput): EmergencyPlan {
  const pack = getPack(input.country);
  const steps: Step[] = [];

  if (input.when === "about_to_pay") {
    steps.push({
      id: "pause",
      title: "Pause the next payment",
      detail: [
        "No real bank, police force or government office needs a payment made in the next few minutes.",
        "It is fine to say \"I'll call you back\" and hang up.",
      ],
      contacts: [],
      sources: [],
    });
  }

  const providerContacts: Contact[] = [];
  if (pack?.bankHelp && ["bank_transfer", "upi", "card", "cash_or_courier", "not_sure"].includes(input.method)) {
    providerContacts.push(pack.bankHelp);
  }
  steps.push({
    id: "contact_provider",
    title: `Contact ${PROVIDER_WORDS[input.method]} now`,
    detail: [
      ...providerDetail(input.method),
      "Never use a number the caller gave you, or one from a text or email.",
      "If possible, call from a different phone. Scammers sometimes keep a line open.",
    ],
    contacts: providerContacts,
    sources: [FTC_SCAMMED, ...providerContacts.map((c) => c.source)],
  });

  if (input.remoteAccess !== "no") {
    steps.push({
      id: "stop_remote",
      title: input.remoteAccess === "yes" ? "Stop the remote access" : "Check for remote access",
      detail: [
        "Turn off the internet on that computer or phone (switch off Wi-Fi, or unplug the cable).",
        "Close and uninstall any app the caller asked you to install.",
        "From a different device, change the passwords for online banking and email, and turn on two-step sign-in.",
        "Update security software and run a scan before using the device for banking again.",
      ],
      contacts: [],
      sources: [FTC_SCAMMED],
    });
  }

  steps.push({
    id: "keep_evidence",
    title: "Keep the evidence",
    detail: [
      "Don't delete messages, call logs, emails or receipts, even if they're embarrassing.",
      "Write down the time of each call, the numbers used, the names given and the amounts.",
      "Take screenshots of any websites or chats.",
    ],
    contacts: [],
    sources: [],
  });

  steps.push({
    id: "report",
    title: "Report it",
    detail: pack
      ? [...pack.regionNotes, "Reporting helps your bank and police. It is not a guarantee of getting the money back."]
      : [
          "Report it to your local police on their non-emergency number, and to your country's official fraud reporting service.",
          "Search for your government's official site yourself rather than following links in messages.",
        ],
    contacts: pack ? pack.report : [],
    sources: pack ? pack.report.map((c) => c.source) : [],
  });

  steps.push({
    id: "watch_for_followups",
    title: "Expect a follow-up approach",
    detail: [
      "People who lost money are often contacted again by someone promising to recover it for a fee. That is usually the same scam.",
      "Real recovery goes through your bank and police, never through someone who contacts you.",
    ],
    contacts: pack ? pack.support : [],
    sources: input.country === "US" ? [FTC_SCAMMED, ...(pack?.support.map((c) => c.source) ?? [])] : (pack?.support.map((c) => c.source) ?? []),
  });

  return {
    emergencyNumber: pack?.emergencyNumber?.phone,
    steps,
    bankScript: bankScript(input),
    urgencyNote:
      input.when === "about_to_pay" || input.when === "last_24_hours"
        ? "Call now. The sooner the bank knows, the more it can try."
        : "It's still worth calling. Banks can sometimes act on older payments, and the report matters either way.",
  };
}

/** Method words for a spoken script: lower case, except acronyms like UPI. */
const scriptMethod = (m: PaymentMethod) => METHOD_LABELS[m].replace(/^[A-Z][a-z]/, (x) => x.toLowerCase());

export function bankScript(input: EmergencyInput): string {
  if (input.caller === "relative") return relativeBankScript(input);
  const what =
    input.when === "about_to_pay"
      ? "I think I'm being asked to make a payment as part of a scam, and I want to stop it."
      : "I think I've made a payment because of a scam.";
  const method = scriptMethod(input.method);
  return [
    "Hello. I need your fraud team, please.",
    what,
    input.when === "about_to_pay" ? `It would be by ${method}. I can tell you the amount and where it's meant to go.` : `It was by ${method}. I can give you the date, amount and where it went.`,
    "Please stop or recall the payment if you can, and put a fraud marker on my account.",
    input.remoteAccess !== "no" ? "Someone may have had remote access to my device, so please check my online banking too." : null,
    "Can you give me a reference number for this call?",
  ]
    .filter(Boolean)
    .join("\n");
}

/** For a relative. Banks usually need the account holder, so the script brings them onto the call. */
function relativeBankScript(input: EmergencyInput): string {
  const method = scriptMethod(input.method);
  return [
    "Hello. I need your fraud team, please. I'm calling with a family member who holds an account with you.",
    input.when === "about_to_pay"
      ? "We think they're being asked to make a payment as part of a scam, and we want to stop it."
      : "We think they've made a payment because of a scam.",
    `${input.when === "about_to_pay" ? "It would be" : "It was"} by ${method}. They're here with me and can confirm who they are.`,
    "Please stop or recall the payment if you can, and put a fraud marker on the account.",
    input.remoteAccess !== "no" ? "Someone may have had remote access to their device, so please check their online banking too." : null,
    "Can you give us a reference number for this call?",
  ]
    .filter(Boolean)
    .join("\n");
}
