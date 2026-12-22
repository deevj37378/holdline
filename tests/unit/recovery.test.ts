import { describe, expect, it } from "vitest";
import { buildRecoveryFile } from "@/lib/recovery";

const base = {
  personName: "Margaret",
  orgs: [{ name: "Northbank", orgType: "bank" }],
  payments: [
    { status: "made", amount: "4,000", currency: "GBP", payee: "safe account", method: "bank_transfer", date: null, reason: null },
    { status: "planned", amount: null, currency: null, payee: null, method: null, date: "Friday", reason: null },
  ],
  claims: [{ summary: "s", saidBy: "Caller", quote: "Verify at northbank-secure.example", status: "contradicted", domains: ["northbank-secure.example"] }],
  accounts: [{ kind: "message", givenBy: "The sender", givenTo: "Margaret", occurredOn: "10 Dec", createdAt: new Date("2026-12-20"), text: "x" }],
  events: [{ text: "Margaret hung up.", occurredOn: null, createdAt: new Date("2026-12-21") }],
  bankContacted: "unknown",
};

describe("recovery file", () => {
  it("states only what's recorded, defangs websites and lists gaps", () => {
    const f = buildRecoveryFile(base);
    expect(f.timeline.map((t) => t.what)).toEqual(["Message received by Margaret.", "Margaret hung up."]);
    expect(f.payments[1]).toMatchObject({ amount: "Amount not known", to: "Not known" });
    expect(f.websites).toEqual(["northbank-secure[.]example"]);
    expect(f.draftReport).toContain("claiming to be from Northbank");
    expect(f.draftReport).toContain("northbank-secure[.]example");
    expect(f.draftReport).not.toMatch(/northbank-secure\.example/);
    expect(f.draftReport).toContain("doesn't match published guidance");
    expect(f.draftReport).toContain("[your name]");
    expect(buildRecoveryFile({ ...base, bankContacted: "no" }).gaps).not.toContain("Whether the bank has been told");
    expect(f.gaps).toContain("Whether the bank has been told");
  });
  it("never calls anything safe or gives a likelihood", () => {
    const f = buildRecoveryFile({ ...base, claims: [], payments: [] });
    expect(f.draftReport).toContain("No payment is known");
    expect(JSON.stringify(f)).not.toMatch(/\bsafe\b(?! account)|%|probab|likely/i);
  });
  it("defangs addresses in every free-text field, but not ordinary full stops", () => {
    const f = buildRecoveryFile({
      ...base,
      payments: [{ status: "made", amount: "10", currency: "GBP", payee: "secure-northbank.com/verify", method: null, date: null, reason: null }],
      claims: [{ summary: "s", saidBy: "Mrs. Smith", quote: "Mrs. Smith said call", status: "not_checked", domains: [] }],
    });
    expect(f.payments[0].to).not.toContain("secure-northbank.com");
    expect(f.draftReport).not.toContain("secure-northbank.com");
    expect(f.draftReport).toContain("Mrs. Smith said call");
  });
});
