import { describe, expect, it } from "vitest";
import { buildCallCard } from "@/lib/talk/call-card";
import { HELP_MOVES, HURT_MOVES } from "@/lib/talk/moves";

describe("call card", () => {
  const claims = [{ summary: "Asked her to move her savings to a safe account.", status: "contradicted", speakerOrgName: "the bank", checks: [{ kind: "process", details: {} }] }];
  it("builds a check from a contradicted process claim", () => {
    const c = buildCallCard({ name: "Mum", orgName: "the bank", claims });
    expect(c.checkTogether).toContain("back of Mum's card");
    expect(c.checkTogether).toContain("move her savings to a safe account");
    expect(c.questions).toHaveLength(3);
    expect(c.askFor).toMatch(/pause, not a confession/);
  });
  it("lists every sourced move, with its basis where the source had one", () => {
    const c = buildCallCard({ name: "Dad", orgName: null, claims: [] });
    expect(c.try).toHaveLength(HELP_MOVES.length);
    expect(c.avoid).toHaveLength(HURT_MOVES.length);
    expect(c.try.find((t) => t.label === "Asks an open question")?.basis).toBe("How could we double-check this safely?");
    expect(c.checkTogether).toMatch(/number you find yourselves/);
  });
});
