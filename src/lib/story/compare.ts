/**
 * Story changes: compare structured facts between accounts given at different
 * times or to different people. Code decides what "differs"; it never says
 * anyone lied, and ordinary explanations stay possible.
 */
export const FACT_FIELDS = ["payee", "amount", "reason", "organisation", "how_met", "secrecy_asked_by"] as const;
export type FactField = (typeof FACT_FIELDS)[number];

export const FACT_LABEL: Record<FactField, string> = {
  payee: "Who the money goes to",
  amount: "How much",
  reason: "Why the money is needed",
  organisation: "Who the caller said they were",
  how_met: "How they met or first got in touch",
  secrecy_asked_by: "Who asked for it to be kept quiet",
};

export type Fact = { accountId: string; field: FactField; value: string; quote: string };
export type Difference = { field: FactField; a: Fact; b: Fact };

const STOP = new Set(["the", "a", "an", "to", "for", "of", "my", "her", "his", "their", "and", "in", "on", "at", "from", "is", "was", "it"]);

function tokens(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((t) => t && !STOP.has(t)),
  );
}

export function parseAmount(s: string): number | null {
  const m = s.replace(/[,\s](?=\d{3}\b)/g, "").match(/(\d+(?:\.\d+)?)\s*(k|thousand|m|million)?/i);
  if (!m) return null;
  let n = Number(m[1]);
  const unit = (m[2] ?? "").toLowerCase();
  if (unit === "k" || unit === "thousand") n *= 1_000;
  if (unit === "m" || unit === "million") n *= 1_000_000;
  return Number.isFinite(n) ? n : null;
}

/** True when two values for the same field can't both be the same thing. */
export function valuesDiffer(field: FactField, x: string, y: string): boolean {
  if (field === "amount") {
    const a = parseAmount(x);
    const b = parseAmount(y);
    if (a == null || b == null) return false; // can't tell: don't claim a difference
    return Math.abs(a - b) > Math.max(a, b) * 0.01;
  }
  const A = tokens(x);
  const B = tokens(y);
  if (A.size === 0 || B.size === 0) return false;
  const inter = [...A].filter((t) => B.has(t)).length;
  if (inter === Math.min(A.size, B.size)) return false; // one contains the other: "grandson" vs "grandson Tom"
  return inter / new Set([...A, ...B]).size < 0.34;
}

/** Pairs of accounts whose facts differ, one pair per field and account pair. */
export function findDifferences(facts: Fact[]): Difference[] {
  const out: Difference[] = [];
  for (const field of FACT_FIELDS) {
    const fs = facts.filter((f) => f.field === field);
    for (let i = 0; i < fs.length; i++)
      for (let j = i + 1; j < fs.length; j++) {
        if (fs[i].accountId === fs[j].accountId) continue;
        if (valuesDiffer(field, fs[i].value, fs[j].value)) out.push({ field, a: fs[i], b: fs[j] });
      }
  }
  // At most one difference per field per pair of accounts.
  const seen = new Set<string>();
  return out.filter((d) => {
    const k = `${d.field}:${[d.a.accountId, d.b.accountId].sort().join("|")}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export const DIFFER_NOTE = "There may be an ordinary explanation: people forget, simplify, or are told new things. This is worth asking about gently, not a sign anyone is lying.";
