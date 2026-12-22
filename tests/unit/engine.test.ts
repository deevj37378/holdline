import { describe, expect, it } from "vitest";
import { applyTurn, band, INITIAL, steadiness, THRESHOLDS, TRANSITIONS, type State } from "@/lib/rehearsal/engine";
import { MOVES, type Move } from "@/lib/rehearsal/moves";

const run = (start: State, turns: Move[][], d: "unsure" | "defensive" | "told_not_to_talk" = "defensive") => {
  let s = start;
  const hist: Move[][] = [];
  let outcome = "continuing";
  for (const t of turns) {
    const r = applyTurn(s, t, d, hist);
    s = r.state;
    outcome = r.outcome;
    hist.push(t);
    if (outcome !== "continuing") break;
  }
  return { s, outcome };
};

describe("transition table", () => {
  it("covers every move exactly", () => expect(Object.keys(TRANSITIONS).sort()).toEqual([...MOVES].sort()));
  it("helps never raise defensiveness except asking for a pause; hurts never raise trust", () => {
    for (const [m, [t, d]] of Object.entries(TRANSITIONS)) {
      if (["accuses", "shames", "ultimatum", "piles_evidence", "takes_control", "mocks_relationship"].includes(m)) expect(t).toBeLessThan(0);
      else if (m !== "asks_pause") expect(d).toBeLessThanOrEqual(0);
    }
  });
});

describe("applyTurn", () => {
  it("clamps to 0..100", () => {
    const r = applyTurn({ trust: 2, defensiveness: 98, willingness_to_pause: 1 }, ["shames", "ultimatum"], "told_not_to_talk");
    expect(r.state.trust).toBe(0);
    expect(r.state.defensiveness).toBe(100);
    expect(r.state.willingness_to_pause).toBe(0);
  });
  it("counts each move once per turn", () => {
    const a = applyTurn(INITIAL.unsure, ["listens_reflects"], "unsure").state;
    const b = applyTurn(INITIAL.unsure, ["listens_reflects", "listens_reflects"], "unsure").state;
    expect(b).toEqual(a);
  });
  it("hurts land harder when told not to talk to family", () => {
    const u = applyTurn(INITIAL.unsure, ["accuses"], "unsure").state;
    const t = applyTurn(INITIAL.unsure, ["accuses"], "told_not_to_talk").state;
    expect(t.defensiveness - INITIAL.unsure.defensiveness).toBeGreaterThan(u.defensiveness - INITIAL.unsure.defensiveness);
  });
  it("repeating the same help move three turns running counts half", () => {
    const first = applyTurn(INITIAL.unsure, ["open_question"], "unsure", []).applied[0].delta[0];
    const third = applyTurn(INITIAL.unsure, ["open_question"], "unsure", [["open_question"], ["open_question"]]).applied[0].delta[0];
    expect(third).toBe(first / 2);
  });
  it("silence lets defensiveness settle by one", () => {
    expect(applyTurn(INITIAL.defensive, [], "defensive").state.defensiveness).toBe(INITIAL.defensive.defensiveness - 1);
  });
  it("asking for a pause too early backfires", () => {
    const r = applyTurn(INITIAL.told_not_to_talk, ["asks_pause"], "told_not_to_talk");
    expect(r.state.defensiveness).toBeGreaterThan(INITIAL.told_not_to_talk.defensiveness);
    expect(r.outcome).toBe("continuing");
  });
});

describe("outcomes", () => {
  it("accusing and shaming ends the call when defensive", () => {
    expect(run(INITIAL.defensive, [["accuses"], ["shames", "piles_evidence"]]).outcome).toBe("ended_call");
  });
  it("she doesn't give in because Anna wins an argument: evidence alone never earns a pause", () => {
    const r = run(INITIAL.unsure, [["piles_evidence"], ["piles_evidence", "asks_pause"], ["piles_evidence", "asks_pause"]], "unsure");
    expect(r.outcome).not.toBe("agreed_pause");
  });
  it("listening, then checking together, then asking for a pause can earn one", () => {
    const r = run(INITIAL.defensive, [
      ["open_question"],
      ["listens_reflects", "normalises"],
      ["feeling_without_blame", "leaves_choice"],
      ["offers_check_together", "open_question"],
      ["listens_reflects", "offers_check_together"],
      ["leaves_choice", "asks_pause"],
    ]);
    expect(r.outcome).toBe("agreed_pause");
    expect(r.s.trust).toBeGreaterThanOrEqual(THRESHOLDS.pauseTrust);
  });
  it("a pause is never agreed without being asked for", () => {
    const r = run(INITIAL.unsure, Array(10).fill(["listens_reflects", "offers_check_together", "leaves_choice"]), "unsure");
    expect(r.outcome).toBe("continuing");
    expect(r.s.willingness_to_pause).toBeGreaterThanOrEqual(THRESHOLDS.pauseWillingness);
  });
  it("the hardest setting takes more good turns than the easiest", () => {
    const good: Move[][] = Array(12).fill(["listens_reflects", "open_question", "leaves_choice", "asks_pause"]);
    const count = (d: "unsure" | "told_not_to_talk") => {
      let s = INITIAL[d];
      const hist: Move[][] = [];
      for (let i = 0; i < good.length; i++) {
        const r = applyTurn(s, good[i], d, hist);
        s = r.state;
        hist.push(good[i]);
        if (r.outcome === "agreed_pause") return i + 1;
      }
      return 99;
    };
    expect(count("told_not_to_talk")).toBeGreaterThan(count("unsure"));
  });
});

describe("bands and steadiness", () => {
  it("bands follow the state", () => {
    expect(band({ trust: 80, defensiveness: 10, willingness_to_pause: 0 })).toBe("open");
    expect(band({ trust: 50, defensiveness: 75, willingness_to_pause: 0 })).toBe("closed");
    expect(band({ trust: 30, defensiveness: 20, willingness_to_pause: 0 })).toBe("guarded");
  });
  it("steadiness is 0..1 and rises with trust", () => {
    expect(steadiness({ trust: 100, defensiveness: 0, willingness_to_pause: 0 })).toBe(1);
    expect(steadiness({ trust: 0, defensiveness: 100, willingness_to_pause: 0 })).toBe(0);
  });
});
