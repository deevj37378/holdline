/**
 * What doesn't fit, for the case timeline. The same tested code as Check: claims (whose quotes code
 * already found in the account when they were saved) go through the pattern table; message text goes
 * through the code rules and pressure signs. Every reason shown has an exact quote found in the text.
 * No AI here.
 */
import { foldForRules } from "@/lib/checks/confusables";
import { quoteExists } from "@/lib/text/quote";
import { brokenRules, codeSignals, negated, sentences, warnsAgainst, type Source } from "@/lib/check/rules";
import { ACTION_WORDS, hasSuppliedCode, matchPatterns, type Action, type Facts, type Sender, type Situation } from "@/lib/check/patterns";
import { SIGNAL_SOURCE, SIGNAL_WORDS } from "@/lib/check/present";
import type { ClaimPaymentMethod, OrgType, RequestedAction } from "@/lib/checks/process-rules";

export type Misfit = { result: "stop" | "check_first"; why: string; quote: string; source: Source | null };

const SENDER: Record<OrgType, Sender> = {
  bank: "bank",
  police: "police_or_government",
  government: "police_or_government",
  tech_company: "tech_company",
  business: "company",
  family_or_friend: "family_or_friend",
  romance_contact: "stranger",
  unknown: "unclear",
};

function actionFor(req: RequestedAction, method: ClaimPaymentMethod): Action | null {
  switch (req) {
    case "move_money_to_protect":
      return "move_money_to_protect_it";
    case "hand_over_card_or_pin":
    case "withdraw_cash_for_collection":
      return "hand_over_card_or_cash";
    case "buy_gift_cards":
      return "buy_gift_cards";
    case "pay":
      return method === "gift_card" ? "buy_gift_cards" : method === "crypto" || method === "wire" ? "pay_crypto" : "send_money";
    case "install_remote_access":
      return "install_or_share_screen";
    case "share_passcode":
      return "tell_code";
    default:
      return null;
  }
}

export type ClaimFacts = { quote: string; speakerOrgType: string; requestedAction: string; paymentMethod: string };

/** A claim through the pattern table. The request is reported (by the AI draft or the family); code checks its words and direction in the quote. */
export function claimMisfits(c: ClaimFacts, accountText: string): Misfit[] {
  if (!c.quote.trim() || !quoteExists(c.quote, accountText)) return [];
  const what = actionFor(c.requestedAction as RequestedAction, c.paymentMethod as ClaimPaymentMethod);
  const folded = foldForRules(c.quote);
  const sentence = sentences(accountText).find((x) => quoteExists(c.quote, x)) ?? c.quote;
  const fs = foldForRules(sentence);
  const words = what ? ACTION_WORDS[what] : undefined;
  const m = words ? new RegExp(words.source, "iu").exec(fs) : null;
  const warned = warnsAgainst(fs) || (m ? negated(fs, m.index, m[0].length) : false);
  const org = c.speakerOrgType as OrgType;
  const situation: Situation = org === "romance_contact" ? "wrong_number_or_new_friend" : "other";
  const signals = new Set<string>(c.requestedAction === "keep_secret" ? ["secrecy"] : []);
  const facts: Facts = {
    sender: SENDER[org] ?? "unclear",
    situation,
    actions: what ? [{ what, direction: warned ? "tells_reader_not_to" : "asks_reader", quote: c.quote, words: words ? words.test(folded) : false }] : [],
    officialLinksOnly: false,
    hasLinks: /https?:\/\/|www\./i.test(c.quote),
    signals,
    situationQuote: org === "romance_contact" ? c.quote : null,
    suppliedCode: hasSuppliedCode(c.quote),
  };
  return matchPatterns(facts).map((h) => ({ result: h.result, why: h.pattern.name, quote: h.quote, source: h.pattern.source }));
}

/** A message's own words through the code rules and pressure signs. Quotes come from the original text. */
export function messageMisfits(text: string): Misfit[] {
  const out: Misfit[] = [];
  const folded = foldForRules(text);
  const keep = (q: string) => (quoteExists(q, text) ? q : sentences(text).find((s) => quoteExists(q, foldForRules(s))) ?? null);
  for (const b of brokenRules(folded)) {
    const q = keep(b.quote);
    if (q) out.push({ result: "stop", why: b.rule.reason, quote: q, source: b.rule.source });
  }
  for (const s of codeSignals(folded, false)) {
    const q = keep(s.quote);
    if (q) out.push({ result: "check_first", why: SIGNAL_WORDS[s.kind], quote: q, source: SIGNAL_SOURCE[s.kind] ?? null });
  }
  return out;
}
