// Fails if the product contains demo or placeholder content, or controls that do nothing.
// Allowed: `sampleSize` (evaluation sizes) and the old `is_sample` column with its clean-up code.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?|css|mjs|js)$/.test(f)) files.push(p);
  }
})("src");

const WORDS = [/\bsamples?\b/i, /\bdemo\b/i, /lorem/i, /coming soon/i, /\bTODO\b/, /\bFIXME\b/, /\bfictional\b/i, /\bscripted\b/i];
const ALLOW = [/sampleSize/, /is_sample|isSample|SAMPLE_RETENTION_DAYS|sampleCutoff/];
const problems = [];
for (const f of files) {
  const lines = readFileSync(f, "utf8").split("\n");
  lines.forEach((line, i) => {
    const clean = ALLOW.reduce((l, re) => l.replace(new RegExp(re.source, "g"), ""), line);
    for (const re of WORDS) if (re.test(clean)) problems.push(`${f}:${i + 1}: ${re} in "${line.trim().slice(0, 100)}"`);
    if (/href=["'](#|)["']/.test(line)) problems.push(`${f}:${i + 1}: link that goes nowhere`);
  });
  // A button with type="button" and no onClick does nothing.
  const src = lines.join("\n");
  for (const m of src.matchAll(/<button\b[^>]*>/gs)) {
    const tag = m[0];
    if (/type=["']button["']/.test(tag) && !/onClick=/.test(tag)) {
      const line = src.slice(0, m.index).split("\n").length;
      problems.push(`${f}:${line}: button with no action`);
    }
  }
}
if (problems.length) {
  console.error(`check:real found ${problems.length} problem(s):\n` + problems.join("\n"));
  process.exit(1);
}
console.log(`check:real: ${files.length} files, nothing found.`);
