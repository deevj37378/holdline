import { describe, expect, it } from "vitest";
import { buildHelp, HAPPENED, parseProgress, stepsTaken } from "@/lib/emergency/happened";

describe("It already happened", () => {
  it("orders by urgency: end the call, the bank, the device, email, then records", () => {
    const ids = buildHelp({ country: "GB", happened: ["remote_access", "paid", "gave_password"], method: "bank_transfer" }).map((s) => s.id);
    expect(ids).toEqual(["end_call", "contact_provider", "remove_app", "email_password", "other_passwords", "keep_evidence", "report", "recovery_warning"]);
  });

  it("merges duplicates: card details and a card payment are one call; a code and a password are one email step", () => {
    const steps = buildHelp({ country: "US", happened: ["paid", "gave_card", "gave_code", "gave_password"], method: "card" });
    expect(steps.filter((s) => s.id === "contact_provider")).toHaveLength(1);
    expect(steps.filter((s) => s.id === "email_password")).toHaveLength(1);
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
  });

  it("the email password is changed from a different device, and other sessions are signed out", () => {
    const s = buildHelp({ country: "AU", happened: ["account_taken"] }).find((x) => x.id === "email_password")!;
    expect(s.title).toMatch(/different device/);
    expect(s.detail.join(" ")).toMatch(/Sign out of all devices/);
  });

  it("a lost phone number goes to the phone company, before the email step", () => {
    const ids = buildHelp({ country: "SG", happened: ["number_taken"] }).map((s) => s.id);
    expect(ids.indexOf("phone_company")).toBeLessThan(ids.indexOf("email_password"));
  });

  it("every step except keeping evidence has an official source, and an 'I can't do this' route", () => {
    for (const country of ["US", "GB", "IN", "AU", "SG", "OTHER"] as const) {
      const steps = buildHelp({ country, happened: [...HAPPENED], method: "gift_card" });
      for (const s of steps) {
        expect(s.otherWay.length).toBeGreaterThan(0);
        if (s.id !== "keep_evidence" && !(s.id === "report" && country === "OTHER") && !(s.id === "identity" && country !== "US"))
          expect(s.sources.length, `${country} ${s.id}`).toBeGreaterThan(0);
        for (const src of s.sources) expect(src.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });

  it("always warns about people offering to get money back, and never invents a number for other countries", () => {
    const steps = buildHelp({ country: "OTHER", happened: ["not_sure"] });
    expect(steps.at(-1)!.id).toBe("recovery_warning");
    expect(steps.flatMap((s) => s.contacts)).toHaveLength(0);
    expect(steps.map((s) => s.id)).toContain("contact_provider");
  });

  it("saved progress is read defensively, and feeds the record in step order", () => {
    expect(parseProgress("not json")).toBeNull();
    expect(parseProgress(JSON.stringify({ v: 2, happened: [] }))).toBeNull();
    const p = parseProgress(JSON.stringify({ v: 1, country: "GB", happened: ["paid", "evil"], method: "card", steps: { report: { state: "done", at: "2026-12-23T10:00:00Z" }, end_call: { state: "cant", at: "2026-12-23T09:00:00Z" }, bogus: { state: "done", at: "x" } } }))!;
    expect(p.happened).toEqual(["paid"]);
    const steps = buildHelp({ country: "GB", happened: p.happened, method: p.method });
    expect(stepsTaken(steps, p).map((t) => t.title)).toEqual(["If you're still on a call or chat with them, end it", "Report it"]);
  });
});
