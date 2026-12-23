import { describe, expect, it } from "vitest";
import { claimMisfits, messageMisfits } from "@/lib/cases/fit";

describe("case timeline: what doesn't fit, by the same code as Check", () => {
  const msg = "This is your bank's fraud team. Your account is at risk. Move your savings to a safe account today. Don't tell anyone at the branch.";

  it("a claim that the bank asked to move money to protect it matches the safe-account pattern, with its quote", () => {
    const m = claimMisfits({ quote: "Move your savings to a safe account today", speakerOrgType: "bank", requestedAction: "move_money_to_protect", paymentMethod: "bank_transfer" }, msg);
    expect(m.length).toBeGreaterThan(0);
    expect(m[0].result).toBe("stop");
    expect(msg).toContain(m[0].quote);
    expect(m[0].source?.url).toMatch(/^https:/);
  });

  it("a quote that isn't in the account gives nothing", () => {
    expect(claimMisfits({ quote: "Buy gift cards", speakerOrgType: "bank", requestedAction: "buy_gift_cards", paymentMethod: "gift_card" }, msg)).toEqual([]);
  });

  it("a warning against the request never counts", () => {
    const warn = "Your bank will never ask you to move money to a safe account.";
    expect(claimMisfits({ quote: warn, speakerOrgType: "bank", requestedAction: "move_money_to_protect", paymentMethod: "unknown" }, warn).filter((x) => x.result === "stop")).toEqual([]);
  });

  it("an ordinary request from family isn't flagged as a pattern", () => {
    const t = "Mum, can you pay the builder the 200 we agreed on Friday?";
    expect(claimMisfits({ quote: "can you pay the builder the 200 we agreed", speakerOrgType: "family_or_friend", requestedAction: "none", paymentMethod: "bank_transfer" }, t)).toEqual([]);
  });

  it("message text: rules and pressure signs, each with a quote from the original", () => {
    const m = messageMisfits(msg);
    expect(m.some((x) => x.result === "stop")).toBe(true);
    expect(m.some((x) => /secret/i.test(x.why))).toBe(true);
    for (const x of m) expect(msg).toContain(x.quote.trim().replace(/[.!?]$/, ""));
  });

  it("a plain message gives nothing", () => {
    expect(messageMisfits("See you at lunch on Sunday. Love, Sam")).toEqual([]);
  });
});
