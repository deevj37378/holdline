/**
 * Pwned Passwords range search (k-anonymity). Read 23 Dec 2026:
 * https://haveibeenpwned.com/API/v3#SearchingPwnedPasswordsByRange
 * Only the first five characters of the SHA-1 hash leave the browser. No key, no rate limit.
 * Runs in the browser only: the password never reaches HoldLine's server.
 */
export const PWNED_RANGE_URL = "https://api.pwnedpasswords.com/range/";

export async function sha1Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** How many times the hash suffix appears in a range response. Padding rows (count 0) are ignored. */
export function countInRange(body: string, suffix: string): number {
  const want = suffix.toUpperCase();
  for (const line of body.split(/\r?\n/)) {
    const [s, n] = line.trim().split(":");
    if (s?.toUpperCase() === want) return Number(n) || 0;
  }
  return 0;
}

export type PwnedResult = { ok: true; count: number } | { ok: false };

export async function checkPassword(password: string, fetcher: typeof fetch = fetch): Promise<PwnedResult> {
  const hash = await sha1Hex(password);
  try {
    const res = await fetcher(PWNED_RANGE_URL + hash.slice(0, 5), { headers: { "Add-Padding": "true" }, cache: "no-store", referrerPolicy: "no-referrer" });
    if (!res.ok) return { ok: false };
    return { ok: true, count: countInRange(await res.text(), hash.slice(5)) };
  } catch {
    return { ok: false };
  }
}
