import { describe, expect, it } from "vitest";
import cases from "../../evals/payments/cases.json";
import { websiteForCheck, decidePayment, nextFollowUp, paySummary, MAX_FOLLOW_UPS, type PayAnswers } from "@/lib/pay/questions";
import { checkLinks } from "@/lib/check/run";
import { present } from "@/lib/check/present";

const base: PayAnswers = { payee: "company", amount: "", method: "bank_transfer", purpose: "bill_or_work", asker: "payee", website: "" };

describe("I'm about to pay someone", () => {
  for (const c of cases.cases)
    it(`${c.id} ${c.label} → ${c.expect}`, () => {
      const d = decidePayment(c.answers as PayAnswers);
      expect(d.result).toBe(c.expect);
      // Every reason has a quote; nothing accuses.
      for (const r of d.reasons) expect(r.quote.length).toBeGreaterThan(0);
      const v = present(d);
      expect(v.heading).not.toMatch(/safe|scam|\d+%/i);
      for (const r of v.reasons) expect(r.text).not.toMatch(/\bscam|\d+%/i);
    });

  it("never asks more than five follow-ups, and stops when done", () => {
    let a: Partial<PayAnswers> = { ...base };
    let n = 0;
    for (let k = nextFollowUp(a); k; k = nextFollowUp(a)) {
      a = { ...a, [k]: "not_sure" };
      n++;
    }
    expect(n).toBeLessThanOrEqual(MAX_FOLLOW_UPS);
    expect(n).toBeGreaterThan(0);
  });

  it("asks about meeting in person only when it matters, and details changing only after details were given", () => {
    expect(nextFollowUp({ ...base, payee: "met_online", onPhone: "no", secret: "no", lieToBank: "no" })).toBe("metInPerson");
    expect(nextFollowUp({ ...base, asker: "my_idea", purpose: "buying", method: "card", secret: "no" })).toBeNull();
    const afterNo = { ...base, asker: "my_idea" as const, purpose: "buying" as const, secret: "no" as const, gaveDetails: "no" as const };
    expect(nextFollowUp(afterNo)).toBeNull();
    expect(nextFollowUp({ ...base, onPhone: "no", secret: "no", lieToBank: "no", gaveDetails: "yes" })).toBe("detailsChanged");
  });

  it("keeping it secret and lying to the bank are separate questions; lying to the bank is Stop, with the FTC as source", () => {
    expect(nextFollowUp({ ...base, onPhone: "no" })).toBe("secret");
    expect(nextFollowUp({ ...base, onPhone: "no", secret: "no" })).toBe("lieToBank");
    const secretOnly = decidePayment({ ...base, onPhone: "no", secret: "yes", lieToBank: "no" });
    expect(secretOnly.result).toBe("check_first");
    const lie = decidePayment({ ...base, onPhone: "no", secret: "no", lieToBank: "yes" });
    expect(lie.result).toBe("stop");
    const r = lie.reasons.find((x) => x.kind === "rule");
    expect(r).toMatchObject({ ruleId: "lie_to_bank" });
    expect(r && "source" in r && r.source.url).toMatch(/^https:\/\/consumer\.ftc\.gov\//);
  });
  it("payment advice never mentions a message", () => {
    for (const c of cases.cases) {
      const v = present(decidePayment(c.answers as PayAnswers), undefined, "payment");
      expect(`${v.action.title} ${v.action.detail}`).not.toMatch(/message/i);
    }
  });
  it("a message telling you what to say to the bank is Stop, but a warning about it isn't", async () => {
    const { brokenRules } = await import("@/lib/check/rules");
    const ids = (t: string) => brokenRules(t).map((x) => x.rule.id);
    expect(ids("If the bank asks what it's for, say it's for a new kitchen.")).toContain("lie_to_bank");
    expect(ids("Don't tell the cashier the real reason, it will only slow things down.")).toContain("lie_to_bank");
    expect(ids("Si el banco le pregunta, diga que es para su nieto.")).toContain("lie_to_bank");
    expect(ids("Scammers may tell you to lie to your bank about why you're paying.")).not.toContain("lie_to_bank");
    expect(ids("Never lie to your bank about a payment.")).not.toContain("lie_to_bank");
    expect(ids("Tell the bank it's for my new car if you need a reference, ha, I'm joking, just pay the invoice.")).toContain("lie_to_bank");
  });

  it("several 'I'm not sure' answers suggest a second opinion, without accusing", () => {
    const d = decidePayment({ ...base, payee: "not_sure", purpose: "not_sure", asker: "my_idea", secret: "no" });
    expect(d.result).toBe("check_first");
  });

  it("a look-alike website they were given gives Stop, without opening it", async () => {
    const a = { ...base, asker: "my_idea" as const, website: "paypa1.com/pay" };
    const links = await checkLinks(websiteForCheck(a.website), { safeBrowsing: null, rdap: null }, new Date());
    const d = decidePayment(a, links);
    expect(d.result).toBe("stop");
    expect(d.reasons[0].kind).toBe("lookalike");
  });

  it("the summary for their person has their answers and nothing invented", () => {
    const s = paySummary({ ...base, amount: "£250", gaveDetails: "yes" });
    expect(s).toContain("How much: £250");
    expect(s).toContain("Did they give you the account details to pay into? Yes");
  });
});
