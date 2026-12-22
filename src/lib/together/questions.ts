/**
 * "Check it together" questions. Deterministic and adaptive: the next question
 * depends on earlier answers. Never accusing, never uses the word scam.
 * (The safety question about someone watching comes first, separately.)
 */
export type Answer = { q: string; a: string };

const MONEY = /\b(pay|paid|payment|transfer|money|send|sent|account|card|gift|voucher|crypto|bitcoin|bank|cash|savings?)\b/i;
const PRESSURE = /\b(quick|quickly|urgent|today|now|straight away|immediately|secret|private|don'?t tell|not tell|nobody|no one)\b/i;

export const Q = {
  start: "How did this start? Who got in touch first, and how?",
  asked: "What have they asked you to do?",
  why: "Did they say why it needed to happen quickly, or be kept private?",
  next: "What did they say would happen next?",
  wait: "Would you be willing to wait a day, and look at it with someone you trust?",
  check: "Is there anything you'd like to check together?",
} as const;

export const MAX_QUESTIONS = 5;

export function nextQuestion(answers: Answer[]): string | null {
  if (answers.length >= MAX_QUESTIONS) return null;
  const said = (q: string) => answers.find((x) => x.q === q)?.a ?? "";
  if (answers.length === 0) return Q.start;
  if (answers.length === 1) return Q.asked;
  if (answers.length === 2) return MONEY.test(said(Q.asked)) ? Q.why : Q.next;
  if (answers.length === 3) return PRESSURE.test(said(Q.why) + " " + said(Q.next)) ? Q.wait : Q.check;
  if (answers.length === 4) return answers.some((a) => a.q === Q.check) ? null : Q.check;
  return null;
}
