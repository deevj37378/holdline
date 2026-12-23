import { describe, expect, it } from "vitest";
import { doneCount, jobsFor, parseProtect } from "@/lib/protect/jobs";

describe("Protect me jobs", () => {
  it("someone whose screen was controlled starts with removing the apps; otherwise email comes first", () => {
    expect(jobsFor({ phone: "iphone", email: "gmail", screen: "yes" })[0].id).toBe("remove_remote_apps");
    expect(jobsFor({ phone: "android", email: "outlook", screen: "no" })[0].id).toBe("email_2sv");
  });

  it("steps match the phone and email; both phones when not sure", () => {
    const ip = jobsFor({ phone: "iphone", email: "icloud", screen: "no" });
    expect(ip.find((j) => j.id === "screen_lock")!.steps.join(" ")).toMatch(/^iPhone/);
    expect(ip.find((j) => j.id === "screen_lock")!.steps.join(" ")).not.toMatch(/Android/);
    expect(ip.find((j) => j.id === "email_2sv")!.source[0].url).toContain("apple.com");
    const unsure = jobsFor({ phone: "not_sure", email: "not_sure", screen: "not_sure" });
    expect(unsure.find((j) => j.id === "updates")!.steps).toHaveLength(2);
  });

  it("leaves out what we couldn't confirm: SIM PIN on Android, who's signed in outside Gmail", () => {
    const a = jobsFor({ phone: "android", email: "outlook", screen: "no" }).map((j) => j.id);
    expect(a).not.toContain("sim_pin");
    expect(a).not.toContain("who_signed_in");
    expect(jobsFor({ phone: "iphone", email: "gmail", screen: "no" }).map((j) => j.id)).toEqual(expect.arrayContaining(["sim_pin", "who_signed_in"]));
  });

  it("every job has an official https source with a date, and none asks for the code word", () => {
    for (const phone of ["iphone", "android", "not_sure"] as const)
      for (const email of ["gmail", "outlook", "icloud", "other", "not_sure"] as const)
        for (const j of jobsFor({ phone, email, screen: "no" })) {
          expect(j.source.length, j.id).toBeGreaterThan(0);
          for (const s of j.source) {
            expect(s.url).toMatch(/^https:\/\//);
            expect(s.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
          }
          expect(j.steps.length).toBeGreaterThan(0);
        }
    expect(jobsFor({ phone: "iphone", email: "gmail", screen: "no" }).find((j) => j.id === "code_word")!.steps.join(" ")).toMatch(/HoldLine never asks for it/);
  });

  it("counts '3 of 8 done', leaving 'not for me' out; never a score", () => {
    const jobs = jobsFor({ phone: "android", email: "other", screen: "no" });
    const c = doneCount(jobs, { v: 1, jobs: { email_2sv: "done", bank_2sv: "done", updates: "done", sim_pin: "done", code_word: "not_for_me" } });
    expect(c).toEqual({ done: 3, of: jobs.length - 1 });
  });

  it("reads saved progress defensively", () => {
    expect(parseProtect("{")).toBeNull();
    const p = parseProtect({ v: 1, answers: { phone: "iphone", email: "x", screen: "no" }, jobs: { email_2sv: "done", evil: "done", bank_2sv: "maybe" } })!;
    expect(p.answers).toBeUndefined();
    expect(p.jobs).toEqual({ email_2sv: "done" });
  });
});
