import { describe, expect, it } from "vitest";
import { buildPlan, bankScript } from "@/lib/emergency/plan";
import { PACKS, allSources } from "@/lib/emergency/packs";

describe("emergency plan", () => {
  it("orders steps: contact provider, stop remote access, evidence, report", () => {
    const plan = buildPlan({ country: "US", method: "bank_transfer", when: "last_24_hours", remoteAccess: "yes" });
    expect(plan.steps.map((s) => s.id)).toEqual([
      "contact_provider",
      "stop_remote",
      "keep_evidence",
      "report",
      "watch_for_followups",
    ]);
    expect(plan.emergencyNumber).toBe("911");
  });

  it("starts with a pause when the payment has not happened yet", () => {
    const plan = buildPlan({ country: "GB", method: "bank_transfer", when: "about_to_pay", remoteAccess: "no" });
    expect(plan.steps[0].id).toBe("pause");
    expect(plan.steps.find((s) => s.id === "stop_remote")).toBeUndefined();
  });

  it("offers 159 for UK bank payments but not for gift cards", () => {
    const bank = buildPlan({ country: "GB", method: "bank_transfer", when: "last_week", remoteAccess: "no" });
    expect(bank.steps[0].contacts.map((c) => c.phone)).toContain("159");
    const gift = buildPlan({ country: "GB", method: "gift_card", when: "last_week", remoteAccess: "no" });
    expect(gift.steps[0].contacts).toHaveLength(0);
    expect(gift.steps[0].detail.join(" ")).toMatch(/back of the card/);
  });

  it("gives general steps with no invented numbers for other countries", () => {
    const plan = buildPlan({ country: "OTHER", method: "crypto", when: "longer_ago", remoteAccess: "not_sure" });
    expect(plan.emergencyNumber).toBeUndefined();
    const contacts = plan.steps.flatMap((s) => s.contacts);
    expect(contacts).toHaveLength(0);
    expect(plan.steps.map((s) => s.id)).toContain("stop_remote");
  });

  it("bank script mentions remote access only when relevant", () => {
    expect(bankScript({ country: "US", method: "card", when: "last_week", remoteAccess: "no" })).not.toMatch(/remote/);
    expect(bankScript({ country: "US", method: "card", when: "last_week", remoteAccess: "yes" })).toMatch(/remote/);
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
    const plan = buildPlan({ country: "AU", method: "bank_transfer", when: "last_24_hours", remoteAccess: "no" });
    expect(plan.emergencyNumber).toBe("000");
    const phones = plan.steps.flatMap((s) => s.contacts.map((c) => c.phone)).filter(Boolean);
    expect(phones).toEqual(expect.arrayContaining(["1300 292 371", "1800 595 160"]));
  });
  it("Singapore: 999, Police Hotline and ScamShield 1799", () => {
    const plan = buildPlan({ country: "SG", method: "bank_transfer", when: "last_24_hours", remoteAccess: "no" });
    expect(plan.emergencyNumber).toBe("999");
    const phones = plan.steps.flatMap((s) => s.contacts.map((c) => c.phone)).filter(Boolean);
    expect(phones).toEqual(expect.arrayContaining(["1800-255-0000", "1799"]));
  });
  it("India: 1930 in the report step, UPI accepted, and no emergency number we couldn't confirm", () => {
    const plan = buildPlan({ country: "IN", method: "upi", when: "about_to_pay", remoteAccess: "no" });
    expect(plan.emergencyNumber).toBeUndefined();
    expect(PACKS.IN!.emergencyNote).toMatch(/couldn't confirm/);
    expect(plan.steps.find((s) => s.id === "report")!.contacts[0].phone).toBe("1930");
    expect(plan.steps.find((s) => s.id === "contact_provider")!.title).toBe("Contact the bank now");
    expect(plan.bankScript).toContain("It would be by UPI");
  });
});
