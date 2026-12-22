import { describe, expect, it } from "vitest";
import { nextQuestion, Q, MAX_QUESTIONS, type Answer } from "@/lib/together/questions";

const run = (replies: string[]) => {
  const a: Answer[] = [];
  for (const r of replies) {
    const q = nextQuestion(a);
    if (!q) break;
    a.push({ q, a: r });
  }
  return a;
};

describe("check it together questions", () => {
  it("adapts to money and pressure", () => {
    const a = run(["The bank rang me", "Move my savings to a safe account", "They said do it today and don't tell the branch", "maybe", "x"]);
    expect(a.map((x) => x.q)).toEqual([Q.start, Q.asked, Q.why, Q.wait, Q.check]);
  });
  it("takes a gentler route without money", () => {
    const a = run(["A man online", "Talk to him every day", "He'll visit soon", "no", "x"]);
    expect(a.map((x) => x.q)).toEqual([Q.start, Q.asked, Q.next, Q.check]);
  });
  it("never asks more than five and never says scam or accuses", () => {
    expect(run(Array(10).fill("pay today secret")).length).toBeLessThanOrEqual(MAX_QUESTIONS);
    for (const q of Object.values(Q)) expect(q).not.toMatch(/scam|fraud|lie|trick|fool/i);
  });
});
