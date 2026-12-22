import { describe, expect, it } from "vitest";
import { buildCallCard } from "@/lib/rehearsal/call-card";

describe("call card", () => {
  const claims = [{ summary: "Asked her to move her savings to a safe account.", status: "contradicted", speakerOrgName: "Northbank", checks: [{ kind: "process", details: {} }] }];
  it("uses the best practised line and the practised questions", () => {
    const c = buildCallCard({
      name: "Mum",
      orgName: "Northbank",
      claims,
      lines: [
        { text: "You've been scammed!", moves: [{ move: "accuses", quote: "You've been scammed" }], trustDelta: -8 },
        { text: "What did they tell you would happen?", moves: [{ move: "open_question", quote: "What did they tell you" }], trustDelta: 4 },
        { text: "I feel worried, and I love you.", moves: [{ move: "feeling_without_blame", quote: "I feel worried" }], trustDelta: 5 },
      ],
    });
    expect(c.opening).toEqual({ text: "I feel worried, and I love you.", fromPractice: true });
    expect(c.questions[0]).toEqual({ text: "What did they tell you would happen?", fromPractice: true });
    expect(c.questions).toHaveLength(3);
    expect(c.avoid[0].text).toContain("You've been scammed");
    expect(c.avoid[0].text).toContain("(accuses)");
    expect(c.checkTogether).toContain("back of Mum's card");
    expect(c.askFor).toMatch(/pause, not a confession/);
  });
  it("works with no practice and no checks", () => {
    const c = buildCallCard({ name: "Dad", orgName: null, claims: [], lines: [] });
    expect(c.opening.fromPractice).toBe(false);
    expect(c.questions).toHaveLength(3);
    expect(c.checkTogether).toMatch(/number you find yourselves/);
  });
});
