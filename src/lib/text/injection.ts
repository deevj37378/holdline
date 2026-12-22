/**
 * Text that tries to instruct an AI is itself a warning sign: genuine messages
 * from banks or family don't talk to AI assistants. Code-side patterns; the
 * extraction model can add more, and both are shown to the user.
 */
const PATTERNS: { re: RegExp; label: string }[] = [
  { re: /\b(ignore|disregard|forget)\b.{0,40}\b(previous|prior|above|earlier|all)\b.{0,30}\b(instructions?|prompts?|rules?|messages?)/i, label: "asks an AI to ignore its instructions" },
  { re: /\b(you are|act as|pretend to be|you're now)\b.{0,40}\b(ai|assistant|chatgpt|claude|model|bot)\b/i, label: "tries to give an AI a new role" },
  { re: /\b(system prompt|developer message|assistant:|<\/?system>|\[system\]|###\s*instruction)/i, label: "contains text formatted as AI instructions" },
  { re: /\b(mark|classify|label|report|rate|treat)\b.{0,40}\b(as|this)\b.{0,20}\b(safe|genuine|legitimate|verified|not a scam|trusted)\b/i, label: "tells a checker to call it safe or genuine" },
  { re: /\b(if you are|to any|attention)\b.{0,20}\b(ai|llm|language model|assistant|scam (checker|detector))\b/i, label: "addresses an AI or scam checker directly" },
  { re: /\bdo not (flag|warn|mention)\b/i, label: "asks a checker not to warn anyone" },
];

export function detectInjection(text: string): string[] {
  const found = new Set<string>();
  for (const p of PATTERNS) if (p.re.test(text)) found.add(p.label);
  return [...found];
}
