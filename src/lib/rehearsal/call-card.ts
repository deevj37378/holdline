import { isHelp, MOVE_INFO, type Move } from "./moves";

type Line = { text: string; moves: { move: string; quote: string }[]; trustDelta: number };
type ClaimIn = { summary: string; status: string; speakerOrgName: string | null; checks: { kind: string; details: Record<string, unknown> }[] };

export type CallCard = {
  opening: { text: string; fromPractice: boolean };
  questions: { text: string; fromPractice: boolean }[];
  checkTogether: string;
  avoid: { text: string; fromPractice: boolean }[];
  askFor: string;
};

/** Built by code from the case and practice lines. No AI. */
export function buildCallCard(input: { name: string; lines: Line[]; claims: ClaimIn[]; orgName: string | null }): CallCard {
  const { name } = input;
  const helpful = input.lines.filter((l) => l.moves.length && l.moves.every((m) => isHelp(m.move as Move)));
  const best = [...helpful].sort((a, b) => b.trustDelta - a.trustDelta)[0];

  const practisedQs = helpful
    .filter((l) => l.moves.some((m) => m.move === "open_question"))
    .map((l) => (l.text.match(/[^.!?]*\?/g) ?? []).map((q) => q.trim()).filter((q) => q.split(/\s+/).length >= 3).pop() ?? "")
    .filter((q) => q && q !== best?.text)
    .filter((t, i, a) => a.indexOf(t) === i)
    .slice(0, 3);
  const org = input.orgName ?? "them";
  const templates = [
    `What did ${org === "them" ? "they" : org} say would happen if you didn't act straight away?`,
    `How did they say you could check they're really ${org === "them" ? "who they say" : `from ${org}`}?`,
    "What would help you feel sure, either way?",
  ];
  const questions = [
    ...practisedQs.map((t) => ({ text: t, fromPractice: true })),
    ...templates.map((t) => ({ text: t, fromPractice: false })),
  ].slice(0, 3);

  const process = input.claims.find((c) => c.status === "contradicted" && c.checks.some((k) => k.kind === "process"));
  const domain = input.claims.find((c) => c.status === "contradicted" && c.checks.some((k) => k.kind === "domain"));
  let checkTogether: string;
  if (process) {
    checkTogether = `Together, call the number on the back of ${name}'s card (not one from the caller) and ask: "Would you ever ask me to ${process.summary.replace(/^asked (her|him|them) to /i, "").replace(/\.$/, "")}?"`;
  } else if (domain) {
    const off = domain.checks.find((k) => k.kind === "domain")?.details?.official;
    checkTogether = `Together, look up ${typeof off === "string" ? off.replace(/\./g, "[.]") : "the official website"} yourselves (not from a link in a message), and compare it with the address in the message.`;
  } else if (input.claims[0]) {
    checkTogether = `Together, call ${input.orgName ?? "the organisation"} on a number you find yourselves (the back of the card, or their official website), and ask whether this is real: \u201c${input.claims[0].summary.replace(/\.$/, "")}\u201d.`;
  } else {
    checkTogether = `Together, call the organisation on a number you find yourselves (the back of the card, or their official website), and ask if the request is real.`;
  }

  // Group by what was said, so one line that did two harmful things appears once.
  const byLine = new Map<string, string[]>();
  for (const l of input.lines)
    for (const m of l.moves)
      if (!isHelp(m.move as Move)) {
        const labels = byLine.get(l.text) ?? [];
        const label = MOVE_INFO[m.move as Move].label;
        if (!labels.includes(label)) byLine.set(l.text, [...labels, label]);
      }
  const avoid = [
    ...[...byLine.entries()].map(([line, labels]) => ({ text: `“${line.slice(0, 120)}” (${labels.join(", ").toLowerCase()})`, fromPractice: true })),
    { text: "“It's a scam” or “You've been fooled”, which ask them to admit they were wrong", fromPractice: false },
    { text: "Threats or deadlines (“If you send more, I'll…”)", fromPractice: false },
    { text: "Asking for their passwords or taking over their accounts", fromPractice: false },
  ].slice(0, 4);

  return {
    opening: best
      ? { text: best.text, fromPractice: true }
      : { text: `I've been thinking about you since we spoke. Can I ask how you're feeling about it all?`, fromPractice: false },
    questions,
    checkTogether,
    avoid,
    askFor: `A pause, not a confession: no more payments until you've checked together, on a number you found yourselves. It stays ${name}'s decision.`,
  };
}
