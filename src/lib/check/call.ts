import { decide, type Decision, type Finding } from "./decide";
import { RULES, type RuleId } from "./rules";
import { matchPatterns, type Action, type CheckedAction, type Sender } from "./patterns";

/**
 * "Someone called me": five short questions, decided by the same rule table.
 * Quotes are the person's own answers, so they're shown as "You said: …".
 */
export const CALLER_TYPES = ["bank", "police_or_government", "tech_company", "family_or_friend", "company", "someone_else"] as const;
export const ASKS = ["money", "code_or_password", "card_details", "hand_over", "install_app", "move_money", "gift_cards_or_crypto", "personal_details", "stay_on_line", "nothing"] as const;
export const YNU = ["yes", "no", "not_sure"] as const;
export const WHO_CALLED = ["they_called", "i_called", "not_sure"] as const;

export type CallAnswers = {
  caller: (typeof CALLER_TYPES)[number];
  asked: (typeof ASKS)[number][];
  secret: (typeof YNU)[number];
  threat: (typeof YNU)[number];
  whoCalled: (typeof WHO_CALLED)[number];
};

export const CALLER_LABELS: Record<CallAnswers["caller"], string> = {
  bank: "My bank",
  police_or_government: "The police, a court or a government office",
  tech_company: "A computer or internet company",
  family_or_friend: "Someone in my family, or a friend",
  company: "A shop, delivery or utility company",
  someone_else: "Someone else, or they didn't say",
};
export const ASK_LABELS: Record<CallAnswers["asked"][number], string> = {
  money: "To pay or send money",
  code_or_password: "A code sent to my phone, a PIN or a password",
  card_details: "My card details",
  hand_over: "To give my card or cash to someone coming to collect it",
  install_app: "To install an app or let them see my screen",
  move_money: "To move my money somewhere to keep it safe",
  gift_cards_or_crypto: "To buy gift cards, crypto, or use Western Union or MoneyGram",
  personal_details: "My date of birth, address or other personal details",
  stay_on_line: "To stay on the line, or call them back on a number they gave",
  nothing: "Nothing yet",
};

const rule = (id: RuleId, quote: string): Finding => {
  const r = RULES.find((x) => x.id === id)!;
  return { level: "stop", kind: "rule", quote, ruleId: id, reason: r.reason, source: r.source, by: "code" };
};

const SENDER: Record<CallAnswers["caller"], Sender> = {
  bank: "bank",
  police_or_government: "police_or_government",
  tech_company: "tech_company",
  family_or_friend: "family_or_friend",
  company: "company",
  someone_else: "stranger",
};
/** Each answer, as a fact for the pattern table. The person's own answers need no quote check. */
const ACTION_FOR: Partial<Record<CallAnswers["asked"][number], { what: Action; said: string }>> = {
  code_or_password: { what: "tell_code", said: "the caller asked for a code, PIN or password" },
  hand_over: { what: "hand_over_card_or_cash", said: "the caller wanted to collect your card or cash" },
  install_app: { what: "install_or_share_screen", said: "the caller asked you to install an app or see your screen" },
  gift_cards_or_crypto: { what: "buy_gift_cards", said: "the caller asked for gift cards, crypto or a money transfer service" },
  move_money: { what: "move_money_to_protect_it", said: "the caller asked you to move your money to keep it safe" },
  money: { what: "send_money", said: "the caller asked for money" },
  personal_details: { what: "give_personal_details", said: "the caller asked for personal details" },
};

/** "Someone called me": the same pattern table as messages, built from the person's answers. */
export function callFindings(a: CallAnswers): Finding[] {
  const f: Finding[] = [];
  const said = (what: string) => `You said: ${what}.`;
  const asked = new Set(a.asked);
  const actions: CheckedAction[] = [...asked].flatMap((k) => {
    const x = ACTION_FOR[k];
    return x ? [{ what: x.what, direction: "asks_reader" as const, quote: said(x.said), words: true }] : [];
  });
  const signals = new Set<string>();
  if (a.secret === "yes") signals.add("secrecy");
  // A voice can be copied: someone saying they're family and asking for money is treated like a new number.
  if (a.caller === "family_or_friend" && asked.has("money")) signals.add("family_emergency");
  const hits = matchPatterns({
    sender: SENDER[a.caller],
    situation: a.caller === "family_or_friend" ? "emergency_or_favour" : "other",
    actions,
    officialLinksOnly: false,
    hasLinks: false,
    signals,
    situationQuote: null,
    suppliedCode: false,
  });
  for (const h of hits)
    f.push({ level: h.result, kind: "pattern", quote: h.quote, pattern: h.pattern.id, name: h.pattern.name, source: h.pattern.source, advice: h.pattern.advice, by: "call" });

  if (a.caller === "police_or_government" && asked.has("money") && a.threat === "yes") f.push(rule("arrest_and_pay", said("someone from the police or government warned you and asked for money")));
  if (asked.has("stay_on_line"))
    f.push({ level: "check_first", kind: "call", quote: "Callers who keep you on the line, or give you their own number to call back, stop you checking with anyone else.", signal: "stay_on_line" });
  if (a.secret === "yes") f.push({ level: "check_first", kind: "signal", quote: said("they asked you to keep it secret"), signal: "secrecy", by: "code" });
  if (a.threat === "yes") f.push({ level: "check_first", kind: "signal", quote: said("they warned something bad would happen"), signal: "threat", by: "code" });
  if (asked.has("money") && !hits.length) f.push({ level: "check_first", kind: "signal", quote: said("they asked for money"), signal: "payment", by: "code" });
  if (asked.has("card_details")) f.push({ level: "check_first", kind: "signal", quote: said("they asked for your card details"), signal: "private_details", by: "code" });
  if (a.whoCalled !== "i_called" && !asked.has("nothing"))
    f.push({ level: "check_first", kind: "call", quote: "You didn't call them on a number you found yourself, so you can't be sure who it was.", signal: "they_called_first" });
  return f;
}

export function decideCall(a: CallAnswers): Decision {
  return decide(callFindings(a), [{ id: "call_rules", label: "Your answers, compared with what real organisations say they never ask", status: "nothing" }]);
}
