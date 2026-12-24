import { describe, expect, it } from "vitest";
import { matchPatterns, type Facts, type CheckedAction } from "@/lib/check/patterns";
import { runCheck, type AiOutcome, type AiReading } from "@/lib/check/run";
import { present } from "@/lib/check/present";

const facts = (p: Partial<Facts>): Facts => ({
  sender: "unclear",
  situation: "other",
  actions: [],
  officialLinksOnly: false,
  hasLinks: false,
  signals: new Set(),
  situationQuote: null,
  suppliedCode: false,
  ...p,
});
const act = (what: CheckedAction["what"], quote: string, words = true, direction: CheckedAction["direction"] = "asks_reader"): CheckedAction => ({ what, direction, quote, words });
const results = (f: Facts) => matchPatterns(f).map((h) => [h.pattern.id, h.result]);

describe("pattern table", () => {
  it("sign-in code trick: a code the sender supplied, typed into a site, even the real one", () => {
    expect(results(facts({ suppliedCode: true, hasLinks: true, officialLinksOnly: true, actions: [act("enter_code_on_site", "type in the code")] }))).toEqual([["code_on_site", "stop"]]);
    // Typing a reference from a card left at your door, on the real site, is fine.
    expect(results(facts({ hasLinks: true, officialLinksOnly: true, actions: [act("enter_code_on_site", "enter the reference on the card", false)] }))).toEqual([]);
  });
  it("a warning never causes Stop", () => {
    for (const what of ["tell_code", "move_money_to_protect_it", "hand_over_card_or_cash", "buy_gift_cards", "install_or_share_screen"] as const)
      expect(results(facts({ sender: "bank", actions: [act(what, "q", true, "tells_reader_not_to")] }))).toEqual([]);
  });
  it("someone wants your code: Stop when the request's own words are in the quote, otherwise check first", () => {
    expect(results(facts({ actions: [act("tell_code", "send me the 6 digits")] }))).toEqual([["code", "stop"]]);
    expect(results(facts({ actions: [act("tell_code", "send me what you got", false)] }))).toEqual([["code", "check_first"]]);
  });
  it("courier for your card needs a bank, police or tech company", () => {
    expect(results(facts({ sender: "police_or_government", actions: [act("hand_over_card_or_cash", "a courier will collect your card")] }))).toEqual([["courier", "stop"]]);
    // Two people settling up in cash is never Stop.
    expect(results(facts({ sender: "family_or_friend", actions: [act("hand_over_card_or_cash", "I'll give you the cash on Sunday")] }))).toEqual([]);
  });
  it("pay to receive money: Stop, but not a delivery fee on an official address", () => {
    expect(results(facts({ situation: "unexpected_money", actions: [act("pay_fee_to_get_money", "pay the release fee")] }))).toEqual([["pay_to_receive", "stop"]]);
    expect(results(facts({ sender: "delivery", situation: "routine_notice", hasLinks: true, officialLinksOnly: true, actions: [act("pay_fee_to_get_money", "pay the fee")] }))).toEqual([]);
    expect(results(facts({ situation: "unexpected_money", hasLinks: true, officialLinksOnly: true, actions: [act("pay_fee_to_get_money", "pay the fee")] }))).toEqual([]);
  });
  it("family with a new number is check first, and needs money plus a new number or secrecy", () => {
    expect(results(facts({ sender: "family_or_friend", signals: new Set(["family_emergency"]), actions: [act("send_money", "can you send £300")] }))).toEqual([["family_new_number", "check_first"]]);
    expect(results(facts({ sender: "family_or_friend", actions: [act("send_money", "can you send £300")] }))).toEqual([]);
  });
  it("patterns about a situation need a quote code found", () => {
    expect(results(facts({ situation: "wrong_number_or_new_friend" }))).toEqual([]);
    expect(results(facts({ situation: "wrong_number_or_new_friend", situationQuote: "I must have the wrong number" }))).toEqual([["new_friend", "check_first"]]);
  });
});

const reading = (p: Partial<AiReading>): AiReading => ({ screenshotText: "", sender: "unclear", situation: "other", situationQuote: "", actions: [], signals: [], instructionsAimedAtAI: [], ...p });
const run = (text: string, r?: Partial<AiReading>) =>
  runCheck({ text, hasImages: false }, { ai: async (): Promise<AiOutcome> => (r ? { ran: true, reading: reading(r) } : { ran: false, reason: "off" }), safeBrowsing: "skip", rdap: "skip" });

describe("checks with facts", () => {
  it("a bank's genuine warning about safe accounts isn't Stop (F2), with or without the AI", async () => {
    const t = "Barclays: Scammers may ask you to move your money to a safe account. We'll never ask you to do this.";
    expect((await run(t)).result).not.toBe("stop");
    const withAi = await run(t, { sender: "bank", situation: "security_warning_or_advice", actions: [{ what: "move_money_to_protect_it", direction: "asks_reader", quote: "move your money to a safe account" }] });
    expect(withAi.result).not.toBe("stop");
  });
  it("the AI can't turn a warning sentence into a request", async () => {
    const d = await run("Your code is 482913. Never share this code with anyone.", { actions: [{ what: "tell_code", direction: "asks_reader", quote: "share this code" }] });
    expect(d.result).not.toBe("stop");
  });
  it("a family new-number message is told to ring the number they already had, never the bank card (F3)", async () => {
    const t = "Hi Mum, I dropped my phone, this is my new number. Can you send £300 today?";
    for (const v of [present(await run(t)), present(await run(t, { sender: "family_or_friend", situation: "emergency_or_favour", signals: [{ kind: "family_emergency", quote: "this is my new number" }], actions: [{ what: "send_money", direction: "asks_reader", quote: "Can you send £300 today?" }] }))]) {
      expect(v.action.title).toBe("Ring them on the number you already had.");
      expect(`${v.action.title} ${v.action.detail}`).not.toMatch(/card/i);
    }
  });
  it("a routine notice that only mentions a payment, with no links, has no warning signs", async () => {
    const t = "Your water bill of £42.10 is due on 3 January. You can pay by direct debit or at the post office.";
    const d = await run(t, { sender: "company", situation: "routine_notice", situationQuote: "Your water bill of £42.10 is due on 3 January." });
    expect(d.result).toBe("nothing_found");
  });
  it("the AI's description alone can't clear what code found: a 'call this number now' notice keeps its warning signs", async () => {
    const t = "Your account has been suspended. Call 0800 123 4567 immediately to restore access. This is a routine account notice.";
    // The AI calls it an account problem and leaves out "call the number": code's urgency and threat still stand.
    const d = await run(t, { sender: "company", situation: "account_problem", situationQuote: "This is a routine account notice." });
    expect(d.result).not.toBe("nothing_found");
    // And with no code-checked quote for the situation, nothing is cleared either.
    const d2 = await run("Your account will be closed within 24 hours unless you act now.", { sender: "company", situation: "routine_notice", situationQuote: "" });
    expect(d2.result).not.toBe("nothing_found");
  });
  it("a courier collecting a card for 'the police' is Stop", async () => {
    const t = "This is DC Harris from the fraud squad. A courier will collect your bank card this afternoon to keep it as evidence.";
    const d = await run(t, { sender: "police_or_government", situation: "account_problem", actions: [{ what: "hand_over_card_or_cash", direction: "asks_reader", quote: "A courier will collect your bank card this afternoon to keep it as evidence." }] });
    expect(d.result).toBe("stop");
    expect(present(d).action.title).toBe("Don't hand over your card, PIN or cash to anyone.");
  });
});

describe("Someone called me uses the same table", async () => {
  const { decideCall } = await import("@/lib/check/call");
  const base = { secret: "no", threat: "no", whoCalled: "they_called" } as const;
  it("a bank sending a courier for your card is Stop, with courier advice", () => {
    const d = decideCall({ ...base, caller: "bank", asked: ["hand_over"] });
    expect(d.result).toBe("stop");
    expect(present(d).action.title).toBe("Don't hand over your card, PIN or cash to anyone.");
  });
  it("anyone asking for a code is Stop", () => {
    expect(decideCall({ ...base, caller: "someone_else", asked: ["code_or_password"] }).result).toBe("stop");
  });
  it("being kept on the line is check first and says why", () => {
    const d = decideCall({ ...base, caller: "company", asked: ["stay_on_line"] });
    expect(d.result).toBe("check_first");
    expect(d.reasons.some((r) => r.kind === "call" && r.signal === "stay_on_line")).toBe(true);
  });
  it("family asking for money: ring the number you already had, never bank-card advice", () => {
    const v = present(decideCall({ ...base, caller: "family_or_friend", asked: ["money"] }));
    expect(v.result).toBe("check_first");
    expect(v.action.title).toBe("Ring them on the number you already had.");
  });
});

describe("family texts in other words (F3)", () => {
  it("recognises a borrowed or broken phone and gives family advice, without the AI", async () => {
    for (const t of [
      "Dad it's me, phone's broken so using a mate's. Can you transfer 250 for my rent today?",
      "Mum I'm on my friend's phone, mine got smashed. Need 180 for a train ticket.",
      "Mamá, se me rompió el móvil, este es mi otro número. ¿Me puedes enviar 200 euros?",
    ]) {
      const v = present(await run(t));
      expect(v.result, t).toBe("check_first");
      expect(v.action.title, t).toBe("Ring them on the number you already had.");
    }
  });
});
