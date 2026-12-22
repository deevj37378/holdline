/**
 * Known process: things real organisations publicly say they never do.
 * Each rule stores the exact published wording, the official URL and the date
 * we read it. A claim is marked `contradicted` only when code confirms the
 * claim's structured fields match the rule AND the quote mentions the request.
 * The AI may suggest a rule; the suggestion alone never changes a status.
 */

export const ORG_TYPES = ["bank", "police", "government", "tech_company", "business", "family_or_friend", "romance_contact", "unknown"] as const;
export type OrgType = (typeof ORG_TYPES)[number];

export const REQUESTED_ACTIONS = [
  "move_money_to_protect",
  "hand_over_card_or_pin",
  "withdraw_cash_for_collection",
  "buy_gift_cards",
  "pay",
  "install_remote_access",
  "keep_secret",
  "unsolicited_support_contact",
  "share_passcode",
  "none",
] as const;
export type RequestedAction = (typeof REQUESTED_ACTIONS)[number];

export const PAYMENT_METHODS = ["bank_transfer", "card", "cash", "gift_card", "crypto", "wire", "cheque", "other", "unknown", "none"] as const;
export type ClaimPaymentMethod = (typeof PAYMENT_METHODS)[number];

export type ClaimFields = {
  speakerOrgType: OrgType;
  speakerOrgName?: string | null;
  requestedAction: RequestedAction;
  paymentMethod: ClaimPaymentMethod;
  quote: string;
};

export type ProcessRule = {
  id: string;
  title: string;
  /** Plain statement shown first, so it doesn't read as one organisation's opinion. */
  generalStatement: string;
  /** What the published policy says, verbatim. */
  policy: string;
  publisher: string;
  sourceUrl: string;
  sourceTitle: string;
  checkedOn: string;
  cannotProve: string;
  matches: (c: ClaimFields) => boolean;
  /** The quote itself must mention the request, so mislabelled fields can't trigger a rule alone. */
  quoteMentions: RegExp;
};

const anyOf = <T>(xs: readonly T[], v: T) => xs.includes(v);

export const PROCESS_RULES: ProcessRule[] = [
  {
    id: "safe-account",
    generalStatement: "Banks and the police publish that they never ask people to move money to a \"safe account\".",
    title: "Banks and police don't ask you to move money to a 'safe account'",
    policy: "Your bank or the police will never ask you to transfer money to a safe account or ask for your full PIN, password or passcode.",
    publisher: "Ulster Bank",
    sourceUrl: "https://ulsterbank.co.uk/fraud-and-security/fraud-guide/impersonation-scams.html",
    sourceTitle: "Impersonation scams | Ulster Bank",
    checkedOn: "2026-12-22",
    cannotProve: "This doesn't prove who made the call. It shows the request doesn't match what banks and police say they do.",
    matches: (c) => anyOf<OrgType>(["bank", "police"], c.speakerOrgType) && c.requestedAction === "move_money_to_protect",
    quoteMentions: /\b(safe|secure|protect|new account|holding account|move|transfer)/i,
  },
  {
    id: "hand-over-card",
    generalStatement: "Banks and the police publish that they never collect cards, PINs or cash.",
    title: "Banks and police don't collect cards, PINs or cash",
    policy:
      "Your bank, retailers, the police and fraud investigation teams will never ask you to hand over your card, PIN or buy items for collection.",
    publisher: "Ulster Bank",
    sourceUrl: "https://ulsterbank.co.uk/fraud-and-security/fraud-guide/impersonation-scams.html",
    sourceTitle: "Impersonation scams | Ulster Bank",
    checkedOn: "2026-12-22",
    cannotProve: "This doesn't prove who asked. It shows the request doesn't match what banks and police say they do.",
    matches: (c) =>
      anyOf<OrgType>(["bank", "police", "business"], c.speakerOrgType) &&
      anyOf<RequestedAction>(["hand_over_card_or_pin", "withdraw_cash_for_collection", "share_passcode"], c.requestedAction),
    quoteMentions: /\b(card|pin|cash|courier|collect|withdraw|passcode|password|code)/i,
  },
  {
    id: "gift-card-payment",
    generalStatement: "Real businesses and government agencies don't take payment in gift cards.",
    title: "Real businesses and government agencies don't take payment in gift cards",
    policy: "No real business or government agency will ever tell you to buy a gift card to pay them.",
    publisher: "US Federal Trade Commission",
    sourceUrl: "https://consumer.ftc.gov/articles/avoiding-and-reporting-gift-card-scams",
    sourceTitle: "Avoiding and Reporting Gift Card Scams | Consumer Advice",
    checkedOn: "2026-12-22",
    cannotProve: "This doesn't prove who asked. It shows the payment method doesn't match how real businesses and agencies are paid.",
    matches: (c) =>
      anyOf<OrgType>(["bank", "police", "government", "tech_company", "business"], c.speakerOrgType) &&
      (c.paymentMethod === "gift_card" || c.requestedAction === "buy_gift_cards"),
    quoteMentions: /\b(gift ?cards?|vouchers?|itunes|google play|steam|apple card|amazon card)/i,
  },
  {
    id: "crypto-payment",
    generalStatement: "Real businesses and governments don't demand payment in cryptocurrency.",
    title: "Real businesses and governments don't demand payment in cryptocurrency",
    policy:
      "No legitimate business or government will ever email, text, or message you on social media to ask for money. And they will never demand that you buy or pay with cryptocurrency.",
    publisher: "US Federal Trade Commission",
    sourceUrl: "https://consumer.ftc.gov/articles/what-know-about-cryptocurrency-and-scams",
    sourceTitle: "What To Know About Cryptocurrency and Scams | Consumer Advice",
    checkedOn: "2026-12-22",
    cannotProve: "This doesn't prove who asked. It shows the payment method doesn't match how real businesses and governments are paid.",
    matches: (c) =>
      anyOf<OrgType>(["bank", "police", "government", "tech_company", "business"], c.speakerOrgType) && c.paymentMethod === "crypto",
    quoteMentions: /\b(crypto|bitcoin|btc|usdt|tether|ethereum|coin|wallet|atm)/i,
  },
  {
    id: "microsoft-unsolicited",
    generalStatement: "Microsoft says it doesn't make unsolicited support calls.",
    title: "Microsoft doesn't make unsolicited support calls",
    policy: "Microsoft does not make unsolicited calls to offer technical support or ask for personal or financial information.",
    publisher: "Microsoft",
    sourceUrl:
      "https://support.microsoft.com/en-us/windows/protect-yourself-from-tech-support-scams-2ebf91bd-f94c-2a8a-e541-f5c800d18435",
    sourceTitle: "Protect yourself from online scams and attacks | Microsoft Support",
    checkedOn: "2026-12-22",
    cannotProve: "This doesn't prove who called. It shows the call doesn't match what Microsoft says it does.",
    matches: (c) =>
      c.speakerOrgType === "tech_company" &&
      /microsoft|windows/i.test(c.speakerOrgName ?? "") &&
      // Not "pay" on its own: a renewal someone set up themselves is a payment to Microsoft too (found by the dev evaluation, dev-g06).
      anyOf<RequestedAction>(["unsolicited_support_contact", "install_remote_access"], c.requestedAction),
    quoteMentions: /\b(microsoft|windows|computer|virus|support|technician|remote)/i,
  },
  {
    id: "ftc-move-money",
    generalStatement: "The FTC says it never tells anyone to move money to protect it.",
    title: "The FTC never tells you to move money to protect it",
    policy: "The FTC will never tell you to move your money to “protect” it.",
    publisher: "US Federal Trade Commission",
    sourceUrl: "https://www.consumer.ftc.gov/consumer-alerts/2024/01/did-someone-tell-you-move-or-transfer-your-money-it-could-be-scam",
    sourceTitle: "Did someone tell you to move or transfer your money? It could be a scam",
    checkedOn: "2026-12-22",
    cannotProve: "This doesn't prove who called. It shows the request doesn't match what the FTC says it does.",
    matches: (c) =>
      c.speakerOrgType === "government" && /\bftc\b|federal trade/i.test(c.speakerOrgName ?? "") && c.requestedAction === "move_money_to_protect",
    quoteMentions: /\b(safe|secure|protect|move|transfer)/i,
  },
];

export function findRule(id: string | null | undefined) {
  return PROCESS_RULES.find((r) => r.id === id);
}

/** Every rule whose structured fields and quote both match. Deterministic. */
export function matchingRules(c: ClaimFields): ProcessRule[] {
  return PROCESS_RULES.filter((r) => r.matches(c) && r.quoteMentions.test(c.quote));
}
