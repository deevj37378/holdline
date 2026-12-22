import type { Band, Outcome } from "./engine";

/**
 * Replies for "practise without AI". These are fixed, written lines chosen by
 * state, clearly labelled as scripted. They are not AI output.
 */
const LINES: Record<Band, string[]> = {
  closed: [
    "I don't want to talk about this any more.",
    "You always think I can't manage my own affairs.",
    "I knew you'd say that. They told me family would interfere.",
  ],
  guarded: [
    "The man from the bank was very professional. He knew things about my account.",
    "I'm not a child. I know what I'm doing.",
    "Why are you asking all these questions?",
  ],
  listening: [
    "Well... he did say it had to be done quickly. That did seem odd.",
    "I suppose I was a bit frightened when he rang.",
    "I'm not sure. He sounded so certain.",
  ],
  open: [
    "I didn't want to worry you. It's been a horrible week.",
    "If we checked, how would we do it?",
    "I don't want to lose my savings. That's all I care about.",
  ],
};

export function scriptedReply(b: Band, outcome: Outcome, turnIdx: number, callsThem: string): string {
  if (outcome === "ended_call") return "I'm going to go now. Goodbye. [ends the call]";
  if (outcome === "agreed_pause") return "All right. I'll wait before sending anything else, and we can look at it together. But it's still my decision.";
  const lines = LINES[b];
  void callsThem;
  return lines[turnIdx % lines.length];
}
