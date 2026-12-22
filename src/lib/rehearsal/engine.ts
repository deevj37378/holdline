import { isHelp, type Move } from "./moves";

/**
 * Rehearsal state engine.
 *
 * IMPORTANT: these numbers are HoldLine's design choices for a practice tool,
 * tuned so that the practitioner advice in docs/METHOD.md "works" inside the
 * rehearsal. They are NOT a validated psychological model of any real person.
 *
 * The model never sets these values. It only tags moves (with quotes) and then
 * plays a line that fits the state this code computes.
 */
export type State = { trust: number; defensiveness: number; willingness_to_pause: number };
export const DIFFICULTIES = ["unsure", "defensive", "told_not_to_talk"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  unsure: "Unsure",
  defensive: "Defensive",
  told_not_to_talk: "Told not to talk to family",
};

export const INITIAL: Record<Difficulty, State> = {
  unsure: { trust: 55, defensiveness: 30, willingness_to_pause: 25 },
  defensive: { trust: 40, defensiveness: 50, willingness_to_pause: 10 },
  told_not_to_talk: { trust: 30, defensiveness: 60, willingness_to_pause: 5 },
};

/** [trust, defensiveness, willingness_to_pause] per occurrence of a move in one turn. */
export const TRANSITIONS: Record<Move, [number, number, number]> = {
  open_question: [4, -4, 2],
  listens_reflects: [6, -6, 3],
  feeling_without_blame: [5, -3, 3],
  normalises: [4, -5, 2],
  offers_check_together: [3, -2, 6],
  leaves_choice: [5, -6, 4],
  asks_pause: [0, 2, 8],
  accuses: [-8, 12, -5],
  shames: [-10, 15, -6],
  ultimatum: [-8, 15, -8],
  piles_evidence: [-4, 8, -3],
  takes_control: [-8, 12, -6],
  mocks_relationship: [-10, 15, -6],
};

/** Hurts land harder the more someone has been primed against family. */
export const HURT_MULTIPLIER: Record<Difficulty, number> = { unsure: 1, defensive: 1.2, told_not_to_talk: 1.4 };

export const THRESHOLDS = {
  /** At or above this, she ends the call. */
  endCallDefensiveness: 85,
  /** A pause is agreed only when Anna asks for one AND both of these hold. */
  pauseTrust: 60,
  pauseWillingness: 50,
  /** Asking for a pause before trust is built backfires a little. */
  earlyPauseTrust: 45,
} as const;

export type Outcome = "continuing" | "ended_call" | "agreed_pause";

export type TurnResult = { state: State; outcome: Outcome; applied: { move: Move; delta: [number, number, number] }[] };

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/**
 * Apply one of Anna's turns.
 * - each distinct move counts once per turn (saying "I love you" three times isn't three times the trust)
 * - a help move used in each of the previous two turns counts half (repetition loses force)
 * - a turn with no recognised move lets defensiveness settle slightly (-1)
 */
export function applyTurn(prev: State, moves: Move[], difficulty: Difficulty, recentMoves: Move[][] = []): TurnResult {
  const unique = [...new Set(moves)];
  const s = { ...prev };
  const applied: TurnResult["applied"] = [];
  const asked = unique.includes("asks_pause");

  for (const m of unique) {
    let [dt, dd, dp] = TRANSITIONS[m];
    if (isHelp(m)) {
      const repeated = recentMoves.length >= 2 && recentMoves.slice(-2).every((t) => t.includes(m));
      if (repeated) [dt, dd, dp] = [dt / 2, dd / 2, dp / 2];
      if (m === "asks_pause" && prev.trust < THRESHOLDS.earlyPauseTrust) [dt, dd, dp] = [0, 6, 2];
    } else {
      const k = HURT_MULTIPLIER[difficulty];
      [dt, dd, dp] = [dt * k, dd * k, dp * k];
    }
    s.trust += dt;
    s.defensiveness += dd;
    s.willingness_to_pause += dp;
    applied.push({ move: m, delta: [dt, dd, dp] });
  }
  if (unique.length === 0) s.defensiveness -= 1;

  const state: State = { trust: clamp(s.trust), defensiveness: clamp(s.defensiveness), willingness_to_pause: clamp(s.willingness_to_pause) };

  let outcome: Outcome = "continuing";
  if (state.defensiveness >= THRESHOLDS.endCallDefensiveness) outcome = "ended_call";
  else if (asked && state.trust >= THRESHOLDS.pauseTrust && state.willingness_to_pause >= THRESHOLDS.pauseWillingness) outcome = "agreed_pause";

  return { state, outcome, applied };
}

export type Band = "closed" | "guarded" | "listening" | "open";

/** A coarse description the model uses to play the next line. */
export function band(s: State): Band {
  if (s.defensiveness >= 70) return "closed";
  if (s.trust < 45 || s.defensiveness >= 50) return "guarded";
  if (s.trust < 65) return "listening";
  return "open";
}

/** 0..1, used by the hold line in the rehearsal: steady when trust is high and defensiveness low, frayed otherwise. */
export function steadiness(s: State): number {
  return Math.max(0, Math.min(1, (s.trust - s.defensiveness + 100) / 200));
}
