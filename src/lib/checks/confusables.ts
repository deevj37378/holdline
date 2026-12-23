/**
 * A small skeleton map for look-alike detection: Unicode confusables
 * (Cyrillic, Greek, fullwidth) plus common ASCII swaps (0/o, 1/l, rn/m, vv/w).
 * Based on the idea of Unicode TR39 skeletons, limited to Latin look-alikes.
 */
const MAP: Record<string, string> = {
  // Cyrillic
  "а": "a", "в": "b", "е": "e", "ё": "e", "к": "k", "м": "m", "н": "h", "о": "o", "р": "p", "с": "c", "т": "t", "у": "y", "х": "x",
  "і": "i", "ї": "i", "ј": "j", "ѕ": "s", "ԁ": "d", "ԛ": "q", "ԝ": "w", "ɡ": "g",
  // Greek
  "α": "a", "β": "b", "ε": "e", "η": "n", "ι": "i", "κ": "k", "ν": "v", "ο": "o", "ρ": "p", "τ": "t", "υ": "u", "χ": "x",
  // Latin variants
  "ı": "i", "ł": "l", "ɩ": "i", "ℓ": "l", "ß": "ss",
  // Digits and ASCII
  "0": "o", "1": "l", "3": "e", "5": "s", "|": "l", "!": "i", "$": "s",
};

export function skeleton(label: string): string {
  let s = label.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  s = [...s].map((ch) => MAP[ch] ?? ch).join("");
  return s
    .replace(/rn/g, "m")
    .replace(/vv/g, "w")
    .replace(/cl/g, "d")
    .replace(/i/g, "l") // i and l are visually close in many fonts
    .replace(/[-_.]/g, "");
}

export function hasNonAscii(s: string): boolean {
  return /[^\x00-\x7F]/.test(s);
}

/** Damerau-Levenshtein (optimal string alignment) distance. */
export function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

const INVISIBLE = /[­᠎​-‏‪-‮⁠-⁤﻿]/g;
const LATIN = /[a-z]/i;
const OTHER = /[Ͱ-ϿЀ-ӿԀ-ԯ]/;

/**
 * Text as the rules should read it: compatibility forms folded (full-width letters), invisible
 * characters removed, and Cyrillic/Greek look-alike letters mapped to Latin inside words that
 * mix scripts ("sаfe" with a Cyrillic а). Words entirely in another script are left alone. A line
 * break inside a sentence (next line starts lower case) becomes a space.
 */
export function foldForRules(text: string): string {
  return text
    .normalize("NFKC")
    .replace(INVISIBLE, "")
    .replace(/[\p{L}\p{M}]+/gu, (w) => (LATIN.test(w) && OTHER.test(w) ? [...w].map((ch) => (OTHER.test(ch) ? (MAP[ch.toLowerCase()] ?? ch) : ch)).join("") : w))
    .replace(/([^\n.!?:।])\n(?=\p{Ll})/gu, "$1 ");
}
