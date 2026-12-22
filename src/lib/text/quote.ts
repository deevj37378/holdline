/**
 * Quote verification. The AI must copy quotes exactly; code confirms each one
 * appears in the source after normalising whitespace, quotation marks, dashes
 * and case. Anything that doesn't is dropped.
 */
export function normaliseForQuote(s: string): string {
  return s
    .normalize("NFKC")
    .replace(/[‘’‚‛′`´]/g, "'")
    .replace(/[“”„‟″«»]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/…/g, "...")
    .replace(/[  -​  　]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function quoteExists(quote: string, source: string): boolean {
  const q = normaliseForQuote(quote);
  if (q.length < 3) return false;
  return normaliseForQuote(source).includes(q);
}

/** Find which of several sources contains the quote (first match). */
export function findQuoteSource<T extends { text: string }>(quote: string, sources: T[]): T | undefined {
  return sources.find((s) => quoteExists(quote, s.text));
}
