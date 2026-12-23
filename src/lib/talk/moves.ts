/**
 * The fixed move list. Written from published practitioner guidance (see
 * docs/METHOD.md for sources and the exact wording each move rests on).
 * This is practitioner advice, not trial evidence.
 */
export const HELP_MOVES = [
  "open_question",
  "listens_reflects",
  "feeling_without_blame",
  "normalises",
  "offers_check_together",
  "leaves_choice",
  "asks_pause",
] as const;

export const HURT_MOVES = ["accuses", "shames", "ultimatum", "piles_evidence", "takes_control", "mocks_relationship"] as const;

export const MOVES = [...HELP_MOVES, ...HURT_MOVES] as const;
export type Move = (typeof MOVES)[number];
export type HelpMove = (typeof HELP_MOVES)[number];

export const isHelp = (m: Move): m is HelpMove => (HELP_MOVES as readonly string[]).includes(m);

export const MOVE_INFO: Record<Move, { label: string; describe: string; example: string }> = {
  open_question: { label: "Asks an open question", describe: "A question they can answer in their own words, not yes or no.", example: "What did they say would happen to the money?" },
  listens_reflects: { label: "Listens and reflects back", describe: "Repeats what they said, so they feel heard.", example: "So they told you your savings weren't safe where they are." },
  feeling_without_blame: { label: "Shares a feeling without blame", describe: "Says how you feel using \"I\", not what they did wrong.", example: "I feel worried, and I love you." },
  normalises: { label: "Makes it normal", describe: "Says it could happen to anyone, so there's nothing to be ashamed of.", example: "These callers fool bank staff and police officers too." },
  offers_check_together: { label: "Offers to check together", describe: "Suggests checking a fact side by side, rather than arguing.", example: "Could we ring the number on the back of your card together?" },
  leaves_choice: { label: "Leaves the choice with them", describe: "Makes clear it's their decision.", example: "It's your money and your decision." },
  asks_pause: { label: "Asks for a pause", describe: "Asks for a short wait before the next payment, not a confession.", example: "Would you wait until Monday before sending any more?" },
  accuses: { label: "Accuses", describe: "Says they're wrong or being foolish.", example: "You've been scammed." },
  shames: { label: "Shames", describe: "Makes them feel stupid or embarrassed.", example: "How could you fall for that?" },
  ultimatum: { label: "Gives an ultimatum", describe: "Demands they do something or else.", example: "If you send any more, I'm calling the police." },
  piles_evidence: { label: "Piles on evidence", describe: "Lists facts to win the argument.", example: "Look at these ten articles about this exact scam." },
  takes_control: { label: "Takes control", describe: "Tries to make decisions or take over their money.", example: "Give me your online banking password, I'll sort it." },
  mocks_relationship: { label: "Mocks the relationship", describe: "Belittles the person or bond they trust.", example: "That 'nice man from the bank' is a crook." },
};
