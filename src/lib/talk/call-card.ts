import { HELP_MOVES, HURT_MOVES, MOVE_INFO } from "./moves";
import { MOVE_BASIS } from "./sources";

type ClaimIn = { summary: string; status: string; speakerOrgName: string | null; checks: { kind: string; details: Record<string, unknown> }[] };

export type Tip = { label: string; describe: string; example: string; basis: string | null };

export type CallCard = {
  opening: string;
  questions: string[];
  checkTogether: string;
  try: Tip[];
  avoid: Tip[];
  askFor: string;
};

const tip = (m: keyof typeof MOVE_INFO): Tip => ({ ...MOVE_INFO[m], basis: MOVE_BASIS[m].quote });

/**
 * Built by code from the case and the sourced conversation guidance (sources.ts). No AI.
 * This is practitioner advice, not trial evidence; the card says so.
 */
export function buildCallCard(input: { name: string; claims: ClaimIn[]; orgName: string | null }): CallCard {
  const { name } = input;
  const org = input.orgName;
  const questions = [
    `What did ${org ?? "they"} say would happen if you didn't act straight away?`,
    `How did they say you could check they're really ${org ? `from ${org}` : "who they say"}?`,
    "What would help you feel sure, either way?",
  ];

  const process = input.claims.find((c) => c.status === "contradicted" && c.checks.some((k) => k.kind === "process"));
  const domain = input.claims.find((c) => c.status === "contradicted" && c.checks.some((k) => k.kind === "domain"));
  let checkTogether: string;
  if (process) {
    checkTogether = `Together, call the number on the back of ${name}'s card (not one from the caller) and ask: "Would you ever ask me to ${process.summary.replace(/^asked (her|him|them) to /i, "").replace(/\.$/, "")}?"`;
  } else if (domain) {
    const off = domain.checks.find((k) => k.kind === "domain")?.details?.official;
    checkTogether = `Together, look up ${typeof off === "string" ? off.replace(/\./g, "[.]") : "the official website"} yourselves (not from a link in a message), and compare it with the address in the message.`;
  } else if (input.claims[0]) {
    checkTogether = `Together, call ${org ?? "the organisation"} on a number you find yourselves (the back of the card, or their official website), and ask whether this is real: “${input.claims[0].summary.replace(/\.$/, "")}”.`;
  } else {
    checkTogether = "Together, call the organisation on a number you find yourselves (the back of the card, or their official website), and ask if the request is real.";
  }

  return {
    opening: "I've been thinking about you since we spoke. Can I ask how you're feeling about it all?",
    questions,
    checkTogether,
    try: HELP_MOVES.map(tip),
    avoid: HURT_MOVES.map(tip),
    askFor: `A pause, not a confession: no more payments until you've checked together, on a number you found yourselves. It stays ${name}'s decision.`,
  };
}
