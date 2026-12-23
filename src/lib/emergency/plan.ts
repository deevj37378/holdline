import type { CountryCode } from "./packs";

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
