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

/** How each method is said out loud. "Not sure" says nothing, so the script never reads "by not sure". */
const SPOKEN: Record<PaymentMethod, string | null> = {
  bank_transfer: "by bank transfer",
  upi: "by UPI",
  card: "on my debit or credit card",
  money_transfer_service: "through a money transfer service",
  gift_card: "with gift cards",
  crypto: "in cryptocurrency",
  cash_or_courier: "in cash, or by handing something to a courier",
  not_sure: null,
};

export function bankScript(input: EmergencyInput & { accessOnly?: boolean }): string {
  if (input.caller === "relative") return relativeBankScript(input);
  const how = SPOKEN[input.method];
  if (input.accessOnly)
    return [
      "Hello. I need your fraud team, please.",
      "I haven't made a payment, but I think someone may be able to get into my account because of a scam.",
      input.method === "card" ? "I gave my card details to someone I don't trust. Please stop the card." : "I gave someone a code, or let them use my device.",
      "Please check my account, block anything that isn't me, and put a fraud marker on it.",
      "Can you give me a reference number for this call?",
    ].join("\n");
  const about = input.when === "about_to_pay";
  return [
    "Hello. I need your fraud team, please.",
    about ? "I think I'm being asked to make a payment as part of a scam, and I want to stop it." : "I think I've made a payment because of a scam.",
    how ? `${about ? "It would be" : "It was"} ${how}.` : null,
    about ? "I can tell you the amount and where it's meant to go." : "I can give you the date, amount and where it went.",
    "Please stop or recall the payment if you can, and put a fraud marker on my account.",
    input.remoteAccess !== "no" ? "Someone may have had remote access to my device, so please check my online banking too." : null,
    "Can you give me a reference number for this call?",
  ]
    .filter(Boolean)
    .join("\n");
}

/** For a relative. Banks usually need the account holder, so the script brings them onto the call. */
function relativeBankScript(input: EmergencyInput & { accessOnly?: boolean }): string {
  const how = SPOKEN[input.method]?.replace("my ", "their ");
  const about = input.when === "about_to_pay";
  return [
    "Hello. I need your fraud team, please. I'm calling with a family member who holds an account with you.",
    input.accessOnly
      ? "They haven't made a payment, but we think someone may be able to get into their account because of a scam."
      : about
        ? "We think they're being asked to make a payment as part of a scam, and we want to stop it."
        : "We think they've made a payment because of a scam.",
    !input.accessOnly && how ? `${about ? "It would be" : "It was"} ${how}.` : null,
    "They're here with me and can confirm who they are.",
    input.accessOnly ? "Please check the account, block anything that isn't them, and put a fraud marker on it." : "Please stop or recall the payment if you can, and put a fraud marker on the account.",
    input.remoteAccess !== "no" ? "Someone may have had remote access to their device, so please check their online banking too." : null,
    "Can you give us a reference number for this call?",
  ]
    .filter(Boolean)
    .join("\n");
}
