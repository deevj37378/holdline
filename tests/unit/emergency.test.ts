import { describe, expect, it } from "vitest";
import { bankScript } from "@/lib/emergency/plan";
import { buildHelp } from "@/lib/emergency/happened";
import { PACKS, allSources } from "@/lib/emergency/packs";

describe("bank script", () => {
  it("bank script mentions remote access only when relevant", () => {
    expect(bankScript({ country: "US", method: "card", when: "last_week", remoteAccess: "no" })).not.toMatch(/remote/);
    expect(bankScript({ country: "US", method: "card", when: "last_week", remoteAccess: "yes" })).toMatch(/remote/);
    // Never "by not sure"; each method has its own words; no payment gets its own script.
    expect(bankScript({ country: "US", method: "not_sure", when: "last_week", remoteAccess: "no" })).not.toMatch(/not sure/i);
    expect(bankScript({ country: "US", method: "cash_or_courier", when: "last_week", remoteAccess: "no" })).toContain("It was in cash");
    const access = bankScript({ country: "US", method: "not_sure", when: "last_week", remoteAccess: "yes", accessOnly: true });
    expect(access).toContain("I haven't made a payment");
    expect(access).not.toMatch(/make a payment as part|It would be|not sure/i);
  });
});

describe("country packs", () => {
  it("every contact has an https official source and a checkedOn date", () => {
    for (const s of allSources()) {
      expect(s.url.startsWith("https://")).toBe(true);
      expect(s.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
  it("every report and support contact has a phone or a url (bank help may be advice only)", () => {
    for (const p of Object.values(PACKS)) {
      for (const c of [...p!.report, ...p!.support]) {
        expect(Boolean(c!.phone || c!.url)).toBe(true);
      }
    }
  });

  it("has all five country packs", () => {
    expect(Object.keys(PACKS).sort()).toEqual(["AU", "GB", "IN", "SG", "US"]);
  });
  it("Australia: 000, ReportCyber and IDCARE, read on official pages", () => {
    const steps = buildHelp({ country: "AU", happened: ["paid"], method: "bank_transfer" });
    expect(PACKS.AU!.emergencyNumber?.phone).toBe("000");
    const phones = steps.flatMap((s) => s.contacts.map((c) => c.phone)).filter(Boolean);
    expect(phones).toEqual(expect.arrayContaining(["1300 292 371", "1800 595 160"]));
  });
  it("Singapore: 999, Police Hotline and ScamShield 1799", () => {
    const steps = buildHelp({ country: "SG", happened: ["paid"], method: "bank_transfer" });
    expect(PACKS.SG!.emergencyNumber?.phone).toBe("999");
    const phones = steps.flatMap((s) => s.contacts.map((c) => c.phone)).filter(Boolean);
    expect(phones).toEqual(expect.arrayContaining(["1800-255-0000", "1799"]));
  });
  it("India: 1930 in the report step, UPI accepted, and no emergency number we couldn't confirm", () => {
    const steps = buildHelp({ country: "IN", happened: ["paid"], method: "upi" });
    expect(PACKS.IN!.emergencyNumber).toBeUndefined();
    expect(PACKS.IN!.emergencyNote).toMatch(/couldn't confirm/);
    expect(steps.find((s) => s.id === "report")!.contacts[0].phone).toBe("1930");
    expect(steps.find((s) => s.id === "contact_provider")!.title).toBe("Call your bank now");
    expect(steps.find((s) => s.id === "contact_provider")!.script).toContain("It was by UPI.");
  });
});
