import type { Band, Outcome } from "./engine";

/**
 * Replies for "practise without AI": fixed, written lines chosen by how the
 * conversation is going AND by what kind of line the relative just said.
 * Clearly labelled as scripted. They are not AI output.
 */
export type Reaction = "hurt" | "question" | "feeling" | "check" | "neutral";

const LINES: Record<Band, Record<Reaction, string[]>> = {
  closed: {
    hurt: ["Don't speak to me like that. I'm not a fool.", "I knew you'd say that. They told me family would interfere."],
    question: ["Why are you asking me all this? It's done.", "I don't want to go over it again."],
    feeling: ["You say that, but you don't trust me to manage my own money.", "Hmm."],
    check: ["I don't need anyone checking up on me.", "They said not to discuss it."],
    neutral: ["I don't want to talk about this any more.", "Can we change the subject?"],
  },
  guarded: {
    hurt: ["That's not fair. He was very professional, he knew things about my account.", "I'm not a child. I know what I'm doing."],
    question: ["He said my savings weren't safe where they were, and it had to be done quickly.", "He rang from the bank's number. I checked."],
    feeling: ["Well. I didn't want to worry you.", "I appreciate that, but there's nothing to worry about."],
    check: ["He said not to ring the branch, someone there might be involved.", "I don't see what checking would change."],
    neutral: ["It's all in hand.", "Why are you asking all these questions?"],
  },
  listening: {
    hurt: ["Now you're making me feel silly.", "I was starting to think about it, but don't push me."],
    question: ["Well... he did say it had to be done quickly. That did seem odd.", "He said if I told anyone, the money could be lost."],
    feeling: ["I suppose I was a bit frightened when he rang.", "It's been a horrible week, to be honest."],
    check: ["How would we even check?", "I'm not sure. He sounded so certain."],
    neutral: ["I'm not sure what to think.", "Go on."],
  },
  open: {
    hurt: ["Please don't be cross with me. I'm trying.", "That hurts a bit, but I know you mean well."],
    question: ["He said the money would be returned next week. I haven't heard since.", "I keep thinking about what he said about my account."],
    feeling: ["I didn't want to worry you. Thank you for not shouting.", "I don't want to lose my savings. That's all I care about."],
    check: ["If we checked, how would we do it?", "All right. Maybe we could look at it together."],
    neutral: ["I'm listening.", "What do you think we should do?"],
  },
};

export function reactionFor(moves: string[]): Reaction {
  const hurts = ["accuses", "shames", "ultimatum", "piles_evidence", "takes_control", "mocks_relationship"];
  if (moves.some((m) => hurts.includes(m))) return "hurt";
  if (moves.some((m) => m === "offers_check_together" || m === "asks_pause" || m === "leaves_choice")) return "check";
  if (moves.some((m) => m === "feeling_without_blame" || m === "normalises")) return "feeling";
  if (moves.some((m) => m === "open_question" || m === "listens_reflects")) return "question";
  return "neutral";
}

/** Picks a line that fits, never repeating one already used in this practice. */
export function scriptedReply(b: Band, outcome: Outcome, moves: string[], usedLines: string[]): string {
  if (outcome === "ended_call") return "I'm going to go now. Goodbye.";
  if (outcome === "agreed_pause") return "All right. I'll wait before sending anything else, and we can look at it together. But it's still my decision.";
  const pool = LINES[b][reactionFor(moves)];
  const fresh = [...pool, ...LINES[b].neutral, ...LINES[b].question].filter((l) => !usedLines.includes(l));
  return fresh[0] ?? pool[0];
}

/** Specific swaps for hurtful moves, used when the AI isn't available. */
export const SWAPS: Record<string, string> = {
  accuses: "Can I ask what they told you about why the money had to move?",
  shames: "These callers fool very sensible people. You're not silly for listening to them.",
  ultimatum: "It's your decision. Could we just wait until Monday and look at it together?",
  piles_evidence: "What would help you feel sure, either way?",
  takes_control: "You stay in charge of your money. Would you like me there when you call the bank?",
  mocks_relationship: "He sounded convincing, didn't he? What did he say that made you trust him?",
};
