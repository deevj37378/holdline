import { decide, type Decision, type Finding } from "./decide";
import { RULES, type RuleId } from "./rules";

/**
 * "Someone called me": five short questions, decided by the same rule table.
 * Quotes are the person's own answers, so they're shown as "You said: …".
 */
export const CALLER_TYPES = ["bank", "police_or_government", "tech_company", "family_or_friend", "company", "someone_else"] as const;
export const ASKS = ["money", "code_or_password", "card_details", "install_app", "move_money", "gift_cards_or_crypto", "personal_details", "nothing"] as const;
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
  install_app: "To install an app or let them see my screen",
  move_money: "To move my money somewhere to keep it safe",
  gift_cards_or_crypto: "To buy gift cards, crypto, or use Western Union or MoneyGram",
  personal_details: "My date of birth, address or other personal details",
  nothing: "Nothing yet",
};

const rule = (id: RuleId, quote: string): Finding => {
  const r = RULES.find((x) => x.id === id)!;
  return { level: "stop", kind: "rule", quote, ruleId: id, reason: r.reason, source: r.source, by: "code" };
};

export function callFindings(a: CallAnswers): Finding[] {
  const f: Finding[] = [];
  const said = (what: string) => `You said: ${what}.`;
  const asked = new Set(a.asked);
  const official = a.caller === "bank" || a.caller === "police_or_government";
  const who = CALLER_LABELS[a.caller].toLowerCase();

  if (asked.has("code_or_password")) f.push(rule("share_code", said(`the caller asked for a code, PIN or password`)));
  if (asked.has("install_app")) f.push(rule("remote_access", said("the caller asked you to install an app or see your screen")));
  if (asked.has("gift_cards_or_crypto")) f.push(rule("gift_cards", said("the caller asked for gift cards, crypto or a money transfer service")));
  if (asked.has("move_money") && official) f.push(rule("safe_account", said(`the caller said they were from ${who} and asked you to move money to keep it safe`)));
  else if (asked.has("move_money")) f.push({ level: "check_first", kind: "signal", quote: said("the caller asked you to move your money"), signal: "payment", by: "code" });
  if (a.caller === "police_or_government" && asked.has("money") && a.threat === "yes") f.push(rule("arrest_and_pay", said("someone from the police or government warned you and asked for money")));

  if (a.secret === "yes") f.push({ level: "check_first", kind: "signal", quote: said("they asked you to keep it secret"), signal: "secrecy", by: "code" });
  if (a.threat === "yes") f.push({ level: "check_first", kind: "signal", quote: said("they warned something bad would happen"), signal: "threat", by: "code" });
  if (asked.has("money")) f.push({ level: "check_first", kind: "signal", quote: said("they asked for money"), signal: "payment", by: "code" });
  if (asked.has("card_details") || asked.has("personal_details"))
    f.push({ level: "check_first", kind: "signal", quote: said("they asked for private details"), signal: "private_details", by: "code" });
  if (a.caller === "family_or_friend" && (asked.has("money") || a.secret === "yes"))
    f.push({ level: "check_first", kind: "signal", quote: said("someone saying they're family asked for help"), signal: "family_emergency", by: "code" });
  if (a.whoCalled !== "i_called" && !asked.has("nothing"))
    f.push({ level: "check_first", kind: "call", quote: "You didn't call them on a number you found yourself, so you can't be sure who it was.", signal: "they_called_first" });
  return f;
}

export function decideCall(a: CallAnswers): Decision {
  return decide(callFindings(a), [{ id: "call_rules", label: "Your answers, compared with what real organisations say they never ask", status: "nothing" }]);
}
