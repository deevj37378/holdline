import { describe, expect, it, vi } from "vitest";
import { runCheck, withDeadline, type AiOutcome } from "@/lib/check/run";

describe("the code result never waits more than the deadline for the AI", () => {
  it("a slow AI is dropped, the code result stands, and it says what wasn't checked", async () => {
    vi.useFakeTimers();
    const never = new Promise<AiOutcome>(() => {});
    const p = runCheck(
      { text: "Your bank's fraud team: move your savings to a safe account today.", hasImages: false },
      { ai: () => withDeadline(never, 10_000), safeBrowsing: "skip", rdap: "skip" },
    );
    await vi.advanceTimersByTimeAsync(10_001);
    const d = await p;
    vi.useRealTimers();
    expect(d.result).toBe("stop");
    const ai = d.checks.find((c) => c.id === "ai");
    expect(ai?.status).toBe("failed");
    expect(ai?.note).toMatch(/took too long/);
  });

  it("a fast AI is used as normal", async () => {
    const r = await withDeadline(Promise.resolve({ ran: false, reason: "off" } as AiOutcome), 10_000);
    expect(r).toEqual({ ran: false, reason: "off" });
  });

  it("an AI that throws counts as failed, not as a crash", async () => {
    expect(await withDeadline(Promise.reject(new Error("x")), 10_000)).toEqual({ ran: false, reason: "failed" });
  });

  it("when today's free AI allowance is used up, it says so plainly and the code result stands", async () => {
    const d = await runCheck(
      { text: "Your bank's fraud team: move your savings to a safe account today.", hasImages: false },
      { ai: async () => ({ ran: false, reason: "allowance" }), safeBrowsing: "skip", rdap: "skip" },
    );
    expect(d.result).toBe("stop");
    expect(d.checks.find((c) => c.id === "ai")?.note).toBe("HoldLine has used today's free AI allowance, so this part wasn't checked. Everything else was.");
  });
});
