import { describe, expect, it } from "vitest";
import { findDifferences, parseAmount, valuesDiffer, type Fact } from "@/lib/story/compare";
import { hashToken, looksLikeToken, newToken } from "@/lib/share/token";

describe("amounts", () => {
  it("parses common formats", () => {
    expect(parseAmount("£4,000")).toBe(4000);
    expect(parseAmount("4k")).toBe(4000);
    expect(parseAmount("USD 12 500.50")).toBe(12500.5);
    expect(parseAmount("about two thousand")).toBeNull();
  });
  it("differs only when both parse and differ", () => {
    expect(valuesDiffer("amount", "£4,000", "4000 GBP")).toBe(false);
    expect(valuesDiffer("amount", "£4,000", "£9,000")).toBe(true);
    expect(valuesDiffer("amount", "£4,000", "some money")).toBe(false);
  });
});

describe("text fields", () => {
  it("treats a fuller version as the same", () => expect(valuesDiffer("payee", "grandson", "her grandson Tom")).toBe(false));
  it("flags genuinely different reasons", () => expect(valuesDiffer("reason", "a safe account to protect savings", "bail for grandson in custody")).toBe(true));
  it("ignores case and punctuation", () => expect(valuesDiffer("organisation", "Northbank Fraud Team", "northbank fraud-team")).toBe(false));
});

describe("findDifferences", () => {
  const f = (accountId: string, field: Fact["field"], value: string): Fact => ({ accountId, field, value, quote: value });
  it("compares across accounts only, once per field and pair", () => {
    const d = findDifferences([
      f("a1", "reason", "to protect her savings in a safe account"),
      f("a1", "reason", "the bank said move it"),
      f("a2", "reason", "a deposit for a new flat"),
      f("a2", "payee", "Northbank safe account"),
      f("a1", "payee", "Northbank safe account"),
    ]);
    expect(d).toHaveLength(1);
    expect(d[0].field).toBe("reason");
  });
  it("finds nothing when stories agree", () => {
    expect(findDifferences([f("a1", "amount", "£4,000"), f("a2", "amount", "4000")])).toHaveLength(0);
  });
});

describe("share tokens", () => {
  it("are 256-bit, URL-safe, and only the hash is stored", () => {
    const { token, hash } = newToken();
    expect(looksLikeToken(token)).toBe(true);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(hash).toBe(hashToken(token));
    expect(hash).not.toContain(token);
    expect(looksLikeToken("../../etc")).toBe(false);
  });
});
