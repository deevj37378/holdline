import type { Source } from "./rules";

/**
 * Facts about a message, and the patterns code builds from them.
 *
 * The AI (or the "Someone called me" answers) reports facts: who the sender claims to be,
 * the situation, and each action mentioned with an exact quote and a direction. Code checks
 * every quote, then this table chooses. Rule 1: a pattern gives "Stop" only when code found
 * the quote in the message AND either the sender/situation fits the pattern or code finds the
 * request's own words in that quote. A warning ("never share this code") can never cause Stop.
 */

export const SENDERS = [
  "bank",
  "police_or_government",
  "tech_company",
  "delivery",
  "family_or_friend",
  "group_leader_or_boss",
  "company",
  "investment_contact",
  "charity",
  "stranger",
  "unclear",
] as const;
export type Sender = (typeof SENDERS)[number];

export const SITUATIONS = [
  "routine_notice",
  "security_warning_or_advice",
  "unexpected_charge",
  "unexpected_money",
  "investment_or_pension_offer",
  "recover_lost_money",
  "emergency_or_favour",
  "wrong_number_or_new_friend",
  "job_offer",
  "account_problem",
  "other",
] as const;
export type Situation = (typeof SITUATIONS)[number];

export const ACTIONS = [
  "tell_code",
  "enter_code_on_site",
  "hand_over_card_or_cash",
  "buy_gift_cards",
  "pay_crypto",
  "send_money",
  "pay_fee_to_get_money",
  "move_money_to_protect_it",
  "install_or_share_screen",
  "call_number_in_message",
  "open_link_in_message",
  "give_personal_details",
  "just_reply",
] as const;
export type Action = (typeof ACTIONS)[number];
export type Direction = "asks_reader" | "tells_reader_not_to";

/** An action after code has checked it: the quote is in the message, and `words` says whether code found the request's own words in it. */
export type CheckedAction = { what: Action; direction: Direction; quote: string; words: boolean };

export type Facts = {
  sender: Sender;
  situation: Situation;
  actions: CheckedAction[];
  /** Every link in the message is an organisation's official address. */
  officialLinksOnly: boolean;
  hasLinks: boolean;
  /** Pressure signs found (by code or AI), such as secrecy or a family emergency / new number. */
  signals: Set<string>;
  /** Exact words that show the situation, checked by code; null if none were confirmed. */
  situationQuote: string | null;
  /** Code found a code-shaped token in the message itself (such as "HKQ7-PLXD"): the sender supplied it. */
  suppliedCode: boolean;
};

/** A code the sender supplies: letters and digits mixed, or a group of 6–8 digits, as written in a message. */
export function hasSuppliedCode(text: string): boolean {
  return /(?<![\p{L}\p{N}])(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9]{3,5}-?[A-Z0-9]{3,5}(?![\p{L}\p{N}])|(?<![\p{N}\p{L}])\d{6,8}(?![\p{N}\p{L}])/u.test(text);
}

/* ---------- The request's own words, per action, in every supported language ---------- */

const B = "(?<![\\p{L}\\p{N}])";
const E = "(?![\\p{L}\\p{N}])";
const w = (alts: string) => new RegExp(`${B}(?:${alts})${E}`, "iu");

export const ACTION_WORDS: Partial<Record<Action, RegExp>> = {
  tell_code: w(
    "otp|one[- ]time (?:pass)?code|passcode|verification code|security code|codes?|digits?|pin|código|codigo|clave|dígitos|ओटीपी|कोड|अंक|पिन",
  ),
  enter_code_on_site: w("otp|passcode|verification code|security code|codes?|digits?|código|codigo|clave|dígitos|ओटीपी|कोड|अंक"),
  hand_over_card_or_cash: w(
    "cards?|bank cards?|debit cards?|credit cards?|cash|courier|collect(?:ed|ion)?|pick (?:it |them )?up|hand (?:it |them )?over|tarjetas?|efectivo|mensajero|recoger|कार्ड|नकद|कैश|कूरियर",
  ),
  buy_gift_cards: w(
    "gift ?cards?|(?:apple|itunes|google ?play|steam|amazon|ebay|vanilla|razer gold|target|walmart|sephora|visa gift) (?:gift )?cards?|itunes|google ?play|steam wallet|razer gold|tarjetas? de regalo|गिफ्ट कार्ड",
  ),
  pay_crypto: w(
    "bitcoin|btc|usdt|tether|ethereum|eth|crypto|cryptocurrency|bitcoin atm|crypto atm|western union|moneygram|criptomonedas?|बिटकॉइन|क्रिप्टो",
  ),
  pay_fee_to_get_money: w(
    "fee|fees|charge|tax|taxes|customs|duty|release|clearance|deposit|processing|insurance|tarifa|aduana|impuesto|cuota|comisión|depósito|शुल्क|फीस|कस्टम|टैक्स",
  ),
  move_money_to_protect_it: w(
    "safe account|secure account|protected account|holding account|move|transfer|protect|safe|secure|cuenta segura|mueva|transfiera|proteger|segura|सुरक्षित|ट्रांसफर",
  ),
  give_personal_details: w(
    "date of birth|birthday|address|passport|driving licen[cs]e|id|identity|social security|ssn|national insurance|medicare|bank details|account number|card number|sort code|cvv|security number|tax number|aadhaar|pan|dni|nie|pasaporte|fecha de nacimiento|dirección|número de cuenta|datos bancarios|आधार|पैन|जन्म तिथि|पता|खाता संख्या",
  ),
  install_or_share_screen: w(
    "anydesk|any desk|teamviewer|quicksupport|rustdesk|ultraviewer|airdroid|logmein|screenconnect|remote|screen|app|install|download|pantalla|instale|instalar|descargue|aplicación|स्क्रीन|ऐप|इंस्टॉल|डाउनलोड",
  ),
};

/* ---------- Sources, read on the official page ---------- */

const FTC_CODE: Source = {
  publisher: "US Federal Trade Commission",
  title: "What’s a verification code and why would someone ask me for it? | Consumer Advice",
  url: "https://consumer.ftc.gov/consumer-alerts/2024/03/whats-verification-code-and-why-would-someone-ask-me-it",
  quote: "Never give your verification code to someone else.",
  checkedOn: "2026-12-23",
};
const TAKE_FIVE_COURIER: Source = {
  publisher: "Take Five to Stop Fraud (UK Finance)",
  title: "Courier fraud | Take Five",
  url: "https://www.takefive-stopfraud.org.uk/protect-yourself/courier-fraud/",
  quote: "Your bank or the police will never send a courier to your home to collect them.",
  checkedOn: "2026-12-23",
};
const FTC_PRIZE: Source = {
  publisher: "US Federal Trade Commission",
  title: "Fake Prize, Sweepstakes, and Lottery Scams | Consumer Advice",
  url: "https://consumer.ftc.gov/articles/fake-prize-sweepstakes-and-lottery-scams",
  quote: "Real prizes are free.",
  checkedOn: "2026-12-23",
};
const FTC_RECOVERY: Source = {
  publisher: "US Federal Trade Commission",
  title: "Refund and Recovery Scams | Consumer Advice",
  url: "https://consumer.ftc.gov/articles/refund-and-recovery-scams",
  quote: "Anyone who asks for your personal or financial information or for upfront fees is a scammer.",
  checkedOn: "2026-12-23",
};
const FTC_ROMANCE: Source = {
  publisher: "US Federal Trade Commission",
  title: "What To Know About Romance Scams | Consumer Advice",
  url: "https://consumer.ftc.gov/articles/what-know-about-romance-scams",
  quote: "Never send money or gifts to a sweetheart you haven’t met in person.",
  checkedOn: "2026-12-23",
};
const FTC_JOB: Source = {
  publisher: "US Federal Trade Commission",
  title: "Job Scams | Consumer Advice",
  url: "https://consumer.ftc.gov/articles/job-scams",
  quote: "Honest employers, including the federal government, will never ask you to pay to get a job.",
  checkedOn: "2026-12-23",
};
const FTC_RENEWAL: Source = {
  publisher: "US Federal Trade Commission",
  title: "How To Spot, Avoid, and Report Tech Support Scams | Consumer Advice",
  url: "https://consumer.ftc.gov/articles/how-spot-avoid-and-report-tech-support-scams",
  quote: "contact the company directly using a phone number you know is real.",
  checkedOn: "2026-12-23",
};
const ULSTER_SAFE: Source = {
  publisher: "Ulster Bank",
  title: "Impersonation scams | Ulster Bank",
  url: "https://www.ulsterbank.co.uk/fraud-and-security/fraud-guide/impersonation-scams.html",
  quote: "Your bank or the police will never ask you to transfer money to a safe account or ask for your full PIN, password or passcode.",
  checkedOn: "2026-12-23",
};
const ULSTER_REMOTE: Source = { ...ULSTER_SAFE, quote: "Don't give anyone remote access to your computer following a cold call or unsolicited message or text." };
const FTC_GIFT: Source = {
  publisher: "US Federal Trade Commission",
  title: "Avoiding and Reporting Gift Card Scams | Consumer Advice",
  url: "https://consumer.ftc.gov/articles/avoiding-and-reporting-gift-card-scams",
  quote: "No real business or government agency will ever tell you to buy a gift card to pay them.",
  checkedOn: "2026-12-22",
};
const FTC_AVOID: Source = {
  publisher: "US Federal Trade Commission",
  title: "How To Avoid a Scam | Consumer Advice",
  url: "https://consumer.ftc.gov/articles/how-avoid-scam",
  quote: "Never pay someone who insists that you can only pay with cryptocurrency, a wire transfer service like Western Union or MoneyGram, a payment app, or a gift card.",
  checkedOn: "2026-12-23",
};
const FTC_SECRET: Source = {
  publisher: "US Federal Trade Commission",
  title: "“Grandpa, I need your help!” How to spot and avoid grandkid scams",
  url: "https://consumer.ftc.gov/consumer-alerts/2026/11/grandpa-i-need-your-help-how-spot-and-avoid-grandkid-scams",
  quote: "Then, the caller will tell you to keep it a secret.",
  checkedOn: "2026-12-23",
};

/* ---------- Advice ---------- */

export type Advice = "code" | "courier" | "pay_to_receive" | "safe_account" | "gift_or_crypto" | "remote" | "family_old_number" | "statement" | "new_friend" | "recovery" | "job" | "face_to_face" | "details" | "delivery";

/** `spoken`: the same advice for a call or a payment, where there is no message. */
export const ADVICE: Record<Advice, { title: string; detail: string; spoken?: string }> = {
  delivery: {
    title: "Don't use the link to pay.",
    detail: "Go to the delivery firm's own website or app yourself and type in your tracking number. If something is really owed, it will show there.",
  },
  code: {
    title: "Don't give or type in the code.",
    detail: "Nobody genuine needs it, not even your bank. If you're worried about your account, open your bank's app or call the number on the back of your card.",
  },
  courier: {
    title: "Don't hand over your card, PIN or cash to anyone.",
    detail: "If someone is coming to collect it, don't open the door to them. Call your bank on the number on the back of your card, from a different phone if you can.",
  },
  pay_to_receive: {
    title: "Don't pay anything to receive money.",
    detail: "Real prizes, refunds and payments don't ask you to pay a fee first. Don't reply or use the links in the message.",
    spoken: "Real prizes, refunds and payments don't ask you to pay a fee first. Don't pay, and don't use any number or website they gave you.",
  },
  safe_account: {
    title: "Don't move your money.",
    detail: "Your money is not safer anywhere else. Call your bank on the number on the back of your card, from a different phone if you can.",
  },
  gift_or_crypto: {
    title: "Don't pay this way.",
    detail: "Real organisations don't ask to be paid in gift cards, crypto or money transfer services. Don't reply or use any link or number in the message.",
    spoken: "Real organisations don't ask to be paid in gift cards, crypto or money transfer services. Don't pay, and don't use any number or website they gave you.",
  },
  remote: {
    title: "Don't install anything or let them see your screen.",
    detail: "If you already did, turn off the internet on that device and go to Help now.",
  },
  family_old_number: {
    title: "Ring them on the number you already had.",
    detail: "Call the number you've always used for them, or ask someone else in the family. Don't send money until you've spoken to them yourself.",
  },
  statement: {
    title: "Look at your real statement first.",
    detail: "Don't call the number or use the link in the message. Check your bank or card statement, or sign in to the company's own app or website yourself.",
    spoken: "Don't use any number or website they gave you. Check your bank or card statement, or sign in to the company's own app or website yourself.",
  },
  new_friend: {
    title: "Be careful with new friends you've never met.",
    detail: "Chats that start with a wrong number often turn into a friendship, then to money or an investment. Don't send money or details to someone you haven't met in person.",
  },
  recovery: {
    title: "Don't pay anyone to get money back or to invest.",
    detail: "People who promise to recover lost money, or offer unusually good returns, often take more. Talk to your own bank or a regulated adviser you found yourself.",
  },
  job: {
    title: "Don't pay or send documents for a job you haven't checked.",
    detail: "Real employers don't charge you to start. Look the company up yourself and contact them using details you found.",
  },
  face_to_face: {
    title: "Ask them face to face, or on a number you already have.",
    detail: "Messages can pretend to be from someone you know. Don't buy or send anything until you've spoken to them yourself.",
  },
  details: {
    title: "Don't send personal details.",
    detail: "Contact the organisation using a number or website you found yourself, not the one in the message.",
    spoken: "Contact the organisation using a number or website you found yourself, not one they gave you.",
  },
};

/* ---------- The table ---------- */

export type PatternId =
  | "code"
  | "code_on_site"
  | "courier"
  | "pay_to_receive"
  | "safe_account"
  | "gift_cards"
  | "crypto"
  | "remote_access"
  | "family_new_number"
  | "surprise_renewal"
  | "new_friend"
  | "recovery_or_investment"
  | "job_upfront"
  | "favour_from_someone_known"
  | "personal_details";

export type Pattern = {
  id: PatternId;
  /** Plain words shown as the reason. */
  name: string;
  result: "stop" | "check_first";
  /** The action this pattern needs, asked of the reader. */
  action?: Action;
  /** Does the sender or situation fit? */
  fits: (f: Facts) => boolean;
  /** For Stop: true if the pattern can't apply at all without a fit (otherwise words alone can confirm it). */
  needsFit?: boolean;
  /** The pattern can't apply at all unless code finds the request's own words in the quote. */
  needsWords?: boolean;
  /** Doesn't apply when every link is an organisation's official address (typing a reference on the real site is fine). */
  notOnOfficialSite?: boolean;
  source: Source;
  advice: Advice;
};

const ORGS: Sender[] = ["bank", "police_or_government", "tech_company"];
const GET_MONEY: Situation[] = ["unexpected_money", "recover_lost_money", "job_offer", "investment_or_pension_offer", "wrong_number_or_new_friend"];
const asks = (f: Facts, what: Action) => f.actions.some((a) => a.what === what && a.direction === "asks_reader");

export const PATTERNS: Pattern[] = [
  { id: "code", name: "It asks for a code sent to your phone. Nobody genuine needs it.", result: "stop", action: "tell_code", fits: () => false, source: FTC_CODE, advice: "code" },
  {
    id: "code_on_site",
    name: "It asks you to type a code they sent into a website. That lets them into your account.",
    result: "stop",
    action: "enter_code_on_site",
    // The trick works on the real site too: what matters is that the sender supplied the code.
    fits: (f) => f.suppliedCode,
    needsFit: true,
    source: FTC_CODE,
    advice: "code",
  },
  {
    id: "courier",
    name: "It says your bank, the police or a company will collect your card or cash. They never do.",
    result: "stop",
    action: "hand_over_card_or_cash",
    fits: (f) => ORGS.includes(f.sender),
    needsFit: true,
    source: TAKE_FIVE_COURIER,
    advice: "courier",
  },
  {
    id: "pay_to_receive",
    name: "It asks you to pay first to receive money, a prize, a job or a refund.",
    result: "stop",
    action: "pay_fee_to_get_money",
    fits: (f) => GET_MONEY.includes(f.situation) && !f.officialLinksOnly,
    needsFit: true,
    source: FTC_PRIZE,
    advice: "pay_to_receive",
  },
  {
    id: "safe_account",
    name: "It asks you to move your money to keep it safe. Banks and police never ask this.",
    result: "stop",
    action: "move_money_to_protect_it",
    fits: (f) => ORGS.includes(f.sender),
    source: ULSTER_SAFE,
    advice: "safe_account",
  },
  // No real business or government agency pays this way, whoever the message says it's from; family is the one exception.
  { id: "gift_cards", name: "It asks you to pay with gift cards.", result: "stop", action: "buy_gift_cards", fits: (f) => f.sender !== "family_or_friend" && f.sender !== "unclear", source: FTC_GIFT, advice: "gift_or_crypto" },
  { id: "crypto", name: "It asks you to pay in crypto or by money transfer service.", result: "stop", action: "pay_crypto", fits: () => false, source: FTC_AVOID, advice: "gift_or_crypto" },
  {
    id: "remote_access",
    name: "It asks you to install an app or let them see your screen.",
    result: "stop",
    action: "install_or_share_screen",
    fits: (f) => f.sender !== "family_or_friend" && f.sender !== "unclear",
    needsFit: true,
    source: ULSTER_REMOTE,
    advice: "remote",
  },
  {
    id: "family_new_number",
    name: "It says it's family, asks for money, and has a new number or wants it kept quiet.",
    result: "check_first",
    action: "send_money",
    fits: (f) => f.sender === "family_or_friend" && (f.signals.has("family_emergency") || f.signals.has("secrecy")),
    needsFit: true,
    source: FTC_SECRET,
    advice: "family_old_number",
  },
  {
    id: "surprise_renewal",
    name: "It's about a charge you didn't expect and wants you to call or click to sort it out.",
    result: "check_first",
    fits: (f) => f.situation === "unexpected_charge" && !f.officialLinksOnly && (asks(f, "call_number_in_message") || asks(f, "open_link_in_message")),
    needsFit: true,
    source: FTC_RENEWAL,
    advice: "statement",
  },
  {
    id: "new_friend",
    name: "It starts a friendship with a stranger, often after a “wrong number”.",
    result: "check_first",
    fits: (f) => f.situation === "wrong_number_or_new_friend",
    needsFit: true,
    source: FTC_ROMANCE,
    advice: "new_friend",
  },
  {
    id: "recovery_or_investment",
    name: "It offers to recover lost money or promises returns from an investment.",
    result: "check_first",
    fits: (f) => f.situation === "recover_lost_money" || f.situation === "investment_or_pension_offer",
    needsFit: true,
    source: FTC_RECOVERY,
    advice: "recovery",
  },
  {
    id: "job_upfront",
    name: "It offers a job but wants money or private details first.",
    result: "check_first",
    fits: (f) => f.situation === "job_offer" && (asks(f, "pay_fee_to_get_money") || asks(f, "give_personal_details") || asks(f, "send_money")),
    needsFit: true,
    source: FTC_JOB,
    advice: "job",
  },
  {
    id: "favour_from_someone_known",
    name: "It asks for an urgent favour involving money from someone you know.",
    result: "check_first",
    // Family money requests are the new-number pattern's job: it needs a new number or secrecy, so "the £40 for the tickets" isn't flagged.
    fits: (f) => f.sender === "group_leader_or_boss" && f.situation === "emergency_or_favour" && (asks(f, "send_money") || asks(f, "buy_gift_cards")),
    needsFit: true,
    source: FTC_SECRET,
    advice: "face_to_face",
  },
  {
    id: "personal_details",
    name: "It asks for personal details.",
    result: "check_first",
    action: "give_personal_details",
    fits: (f) => !f.officialLinksOnly,
    needsFit: true,
    needsWords: true,
    source: FTC_RECOVERY,
    advice: "details",
  },
];

export type PatternHit = { pattern: Pattern; result: "stop" | "check_first"; quote: string };

/**
 * The table, applied. A pattern with an action needs that action asked of the reader with a
 * checked quote. Stop needs a fit or the request's own words; without either it's only
 * "check first". Actions the message warns against never count.
 */
export function matchPatterns(f: Facts): PatternHit[] {
  const hits: PatternHit[] = [];
  for (const p of PATTERNS) {
    const fit = p.fits(f);
    if (p.needsFit && !fit) continue;
    if (!p.action) {
      // Every reason shown needs a quote code found: an action it involves, or the words showing the situation.
      const q = f.actions.find((x) => x.direction === "asks_reader" && ["call_number_in_message", "open_link_in_message", "send_money", "pay_fee_to_get_money", "give_personal_details"].includes(x.what))?.quote ?? f.situationQuote;
      if (fit && q) hits.push({ pattern: p, result: p.result, quote: q });
      continue;
    }
    if (p.notOnOfficialSite && f.officialLinksOnly) continue;
    const a = f.actions.find((x) => x.what === p.action && x.direction === "asks_reader" && (!p.needsWords || x.words));
    if (!a) continue;
    const confirmed = fit || a.words;
    hits.push({ pattern: p, result: p.result === "stop" && confirmed ? "stop" : "check_first", quote: a.quote });
  }
  return hits;
}
