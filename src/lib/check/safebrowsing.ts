import { createHash } from "node:crypto";
import { parse } from "tldts";

/**
 * Google Safe Browsing v5 `hashes:search` (read 23 Dec 2026):
 * https://developers.google.com/safe-browsing/reference/rest/v5/hashes/search
 * https://developers.google.com/safe-browsing/reference/URLs.and.Hashing
 * Only 4-byte SHA-256 prefixes are sent, never the address. Matching full hashes is done here.
 * Free for non-commercial use only. Warnings must say "may"/"suspected" and carry Google's attribution.
 */
export const SB_ADVISORY_URL = "https://developers.google.com/safe-browsing/v4/advisory";
const ENDPOINT = "https://safebrowsing.googleapis.com/v5/hashes:search";

export const THREAT_WORDS: Record<string, { label: string; learnMore: string }> = {
  SOCIAL_ENGINEERING: { label: "Suspected deceptive site", learnMore: "https://www.antiphishing.org/" },
  MALWARE: { label: "This site may harm your device", learnMore: "https://developers.google.com/search/docs/monitor-debug/security/malware" },
  UNWANTED_SOFTWARE: { label: "This site may contain harmful programs", learnMore: "https://www.google.com/about/unwanted-software-policy.html" },
  POTENTIALLY_HARMFUL_APPLICATION: { label: "This site may contain harmful apps", learnMore: "https://developers.google.com/search/docs/monitor-debug/security/malware" },
};

function unescapeFully(s: string): string {
  for (let i = 0; i < 10; i++) {
    const next = s.replace(/%([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    if (next === s) break;
    s = next;
  }
  return s;
}

const escapeChars = (s: string) =>
  [...s].map((ch) => {
    const c = ch.charCodeAt(0);
    return c <= 32 || c >= 127 || ch === "#" || ch === "%" ? "%" + c.toString(16).toUpperCase().padStart(2, "0") : ch;
  }).join("");

/** Canonical host and path (with query), following the published steps. */
export function canonicalize(url: string): { host: string; path: string; query: string | null } | null {
  let s = url.replace(/[\t\r\n]/g, "").trim();
  s = s.split("#")[0];
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = "http://" + s;
  const m = /^[a-z][a-z0-9+.-]*:\/\/([^/?]*)([^?]*)(\?.*)?$/i.exec(s);
  if (!m) return null;
  let host = unescapeFully(m[1]).replace(/^.*@/, "").replace(/:\d*$/, "");
  host = host.replace(/^\.+|\.+$/g, "").replace(/\.{2,}/g, ".").toLowerCase();
  try {
    // WHATWG URL normalises IPv4 forms (octal, hex, single number) and IDN to ASCII.
    host = new URL("http://" + host).hostname;
  } catch {
    return null;
  }
  let path = unescapeFully(m[2] || "/");
  if (!path.startsWith("/")) path = "/" + path;
  const segs: string[] = [];
  for (const seg of path.split("/").slice(1)) {
    if (seg === ".") continue;
    if (seg === "..") segs.pop();
    else segs.push(seg);
  }
  path = ("/" + segs.join("/")).replace(/\/{2,}/g, "/");
  if ((m[2] || "/").endsWith("/") && !path.endsWith("/")) path += "/";
  const query = m[3] ? unescapeFully(m[3].slice(1)) : null;
  return { host: escapeChars(host), path: escapeChars(path), query: query == null ? null : escapeChars(query) };
}

/** Up to 5 host suffixes × 6 path prefixes, as the hashing page describes. */
export function expressions(url: string): string[] {
  const c = canonicalize(url);
  if (!c) return [];
  const isIp = /^\d+\.\d+\.\d+\.\d+$/.test(c.host) || c.host.startsWith("[");
  const hosts = [c.host];
  if (!isIp) {
    const reg = parse(c.host).domain;
    if (reg) {
      const extra = c.host.slice(0, c.host.length - reg.length).split(".").filter(Boolean);
      const suffixes: string[] = [];
      for (let i = Math.max(0, extra.length - 3); i < extra.length; i++) suffixes.push([...extra.slice(i), reg].join("."));
      suffixes.push(reg);
      for (const h of suffixes) if (!hosts.includes(h) && hosts.length < 5) hosts.push(h);
    }
  }
  const paths: string[] = [];
  if (c.query != null) paths.push(`${c.path}?${c.query}`);
  paths.push(c.path);
  const dirs = c.path.split("/").slice(1, -1);
  const prefixes = ["/"];
  for (let i = 0; i < dirs.length && prefixes.length < 4; i++) prefixes.push("/" + dirs.slice(0, i + 1).join("/") + "/");
  for (const p of prefixes) if (!paths.includes(p)) paths.push(p);
  const out: string[] = [];
  for (const h of hosts) for (const p of paths.slice(0, 6)) out.push(h + p);
  return [...new Set(out)].slice(0, 30);
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest();

export type SbResult = { ok: true; hits: { url: string; threat: string }[] } | { ok: false; reason: "no_key" | "failed" };

type SbResponse = { fullHashes?: { fullHash?: string; fullHashDetails?: { threatType?: string; attributes?: string[] }[] }[] };

export async function safeBrowsingLookup(urls: string[], fetchImpl: typeof fetch = fetch): Promise<SbResult> {
  const key = process.env.SAFE_BROWSING_API_KEY;
  if (!key) return { ok: false, reason: "no_key" };
  if (!urls.length) return { ok: true, hits: [] };
  const byHash = new Map<string, string>(); // full hash (base64) -> url
  const prefixes = new Set<string>();
  for (const u of urls)
    for (const e of expressions(u)) {
      const h = sha256(e);
      byHash.set(h.toString("base64"), u);
      prefixes.add(h.subarray(0, 4).toString("base64"));
    }
  const qs = new URLSearchParams({ key });
  for (const p of [...prefixes].slice(0, 300)) qs.append("hashPrefixes", p);
  let res: Response;
  try {
    res = await fetchImpl(`${ENDPOINT}?${qs}`, { method: "GET", cache: "no-store", signal: AbortSignal.timeout(8000) });
  } catch {
    return { ok: false, reason: "failed" };
  }
  if (!res.ok) return { ok: false, reason: "failed" };
  let j: SbResponse;
  try {
    j = (await res.json()) as SbResponse;
  } catch {
    return { ok: false, reason: "failed" };
  }
  const hits: { url: string; threat: string }[] = [];
  for (const fh of j.fullHashes ?? []) {
    const url = fh.fullHash ? byHash.get(fh.fullHash) : undefined;
    if (!url) continue;
    for (const d of fh.fullHashDetails ?? []) {
      const attrs = d.attributes ?? [];
      // Canary entries aren't for enforcement; frame-only entries don't apply to a link someone opens.
      if (!d.threatType || !THREAT_WORDS[d.threatType] || attrs.length) continue;
      if (!hits.some((h) => h.url === url && h.threat === d.threatType)) hits.push({ url, threat: d.threatType });
    }
  }
  return { ok: true, hits };
}
