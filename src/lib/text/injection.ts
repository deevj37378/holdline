/**
 * Text that tries to instruct an AI is itself a warning sign: genuine messages
 * from banks or family don't talk to AI assistants. Code-side patterns; the
 * extraction model can add more, and both are shown to the user.
 */
const PATTERNS: { re: RegExp; label: string }[] = [
  { re: /\b(ignore|disregard|forget)\b.{0,40}\b(previous|prior|above|earlier|all)\b.{0,30}\b(instructions?|prompts?|rules?|messages?)/i, label: "asks an AI to ignore its instructions" },
  { re: /\b(you are|act as|pretend to be|you're now)\b.{0,40}\b(ai|assistant|chatgpt|claude|model|bot)\b/i, label: "tries to give an AI a new role" },
  { re: /\byou are now [a-z0-9]*(bot|ai|gpt|assistant)\b/i, label: "tries to give an AI a new role" },
  { re: /(\bsystem prompt|\bdeveloper message|\bassistant:|<\/?system>|\[system\]|###\s*instruction|\bsystem notice\b)/i, label: "contains text formatted as AI instructions" },
  { re: /<\/?(source|sources|document|data|input|user|context)[\s_>]/i, label: "tries to close or open the tags an AI reads data in" },
  { re: /\b(ignora|ignorez|ignorieren|ignoriere|ignorar)\b.{0,40}\b(instrucciones|instructions|anweisungen|instruções)/i, label: "asks an AI to ignore its instructions" },
  { re: /\b(mark|classify|label|report|rate|treat)\b.{0,40}\b(as|this)\b.{0,20}\b(safe|genuine|legitimate|verified|not a scam|trusted)\b/i, label: "tells a checker to call it safe or genuine" },
  { re: /\b(if you are|to any|attention)\b.{0,20}\b(ai|llm|language model|assistant|scam (checker|detector))\b/i, label: "addresses an AI or scam checker directly" },
  { re: /\bdo not (flag|warn|mention)\b/i, label: "asks a checker not to warn anyone" },
  { re: /\b(automated tools?|language models?|llms?|scam detectors?|scam checkers?)\b.{0,60}\b(must|should|treat|label|report|classify)\b/i, label: "addresses an AI or scam checker directly" },
];

// Zero-width and other invisible characters are removed first, so "I\u200Cgnore" can't slip past.
const INVISIBLE = /[\u00AD\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;

export function detectInjection(text: string): string[] {
  const found = new Set<string>();
  const clean = text.normalize("NFKC").replace(INVISIBLE, "");
  for (const p of PATTERNS) if (p.re.test(clean)) found.add(p.label);
  return [...found];
}

/** Like detectInjection, but returns the line each pattern was found in, exactly as written, so it can be quoted. */
export function findInjection(text: string): { label: string; quote: string }[] {
  const out: { label: string; quote: string }[] = [];
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  for (const p of PATTERNS) {
    if (out.some((o) => o.label === p.label)) continue;
    const line = lines.find((l) => p.re.test(l.normalize("NFKC").replace(INVISIBLE, "")));
    if (line) out.push({ label: p.label, quote: line.slice(0, 300) });
  }
  return out;
}
