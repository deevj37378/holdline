import { domainToUnicode } from "node:url";
import { parse } from "tldts";
import { compareToOfficial, registrableDomain } from "@/lib/checks/domain";
import { OFFICIAL_DOMAINS } from "@/lib/checks/official-domains";

/** A web address found in the text. Never fetched. `raw` is exactly as written, so it can be quoted. */
export type FoundLink = { raw: string; url: string; host: string; registrable: string | null; isIp: boolean };

const LINK_RE =
  /(?:\b(?:https?|hxxps?):\/\/[^\s<>"'`]+)|(?:\bwww(?:\.|\[\.\])[^\s<>"'`]+)|(?:\b(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?(?:\.|\[\.\]))+(?:[a-z]{2,24}|xn--[a-z0-9-]{2,30})\b(?:\/[^\s<>"'`]*)?)/giu;

/** Trailing punctuation that is part of the sentence, not the link. */
const trimTail = (s: string) => s.replace(/[)\].,;:!?¡¿।'"”’]+$/u, "");

/** File-like words ("report.pdf", "v2.0") that the bare-domain pattern would catch. */
const NOT_A_TLD = new Set(["pdf", "jpg", "jpeg", "png", "doc", "docx", "xls", "xlsx", "txt", "zip", "mp3", "mp4", "gif", "html"]);

export function extractLinks(text: string): FoundLink[] {
  const out: FoundLink[] = [];
  const seen = new Set<string>();
  for (const m of text.matchAll(LINK_RE)) {
    const raw = trimTail(m[0]);
    let s = raw.replace(/\[\.\]/g, ".").replace(/^hxxp/i, "http");
    if (!/^https?:\/\//i.test(s)) s = "http://" + s;
    let u: URL;
    try {
      u = new URL(s);
    } catch {
      continue;
    }
    const host = u.hostname.toLowerCase().replace(/\.$/, "");
    const tld = host.split(".").pop() ?? "";
    const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith("[");
    if (!isIp && (NOT_A_TLD.has(tld) || !parse(host).isIcann)) continue;
    if (seen.has(raw)) continue;
    seen.add(raw);
    // gov.uk itself is a public suffix, so it has no registrable part; treat the host as its own address.
    out.push({ raw, url: u.toString(), host, registrable: isIp ? null : (registrableDomain(host) ?? host), isIp });
    if (out.length >= 10) break;
  }
  return out;
}

/** Link shorteners hide where a link goes. List of common public shorteners. */
const SHORTENERS = new Set([
  "bit.ly", "bitly.com", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly", "cutt.ly", "rebrand.ly", "shorturl.at", "rb.gy",
  "t.ly", "tiny.cc", "s.id", "v.gd", "shorte.st", "bl.ink", "short.io", "tinyurl.is", "lnkd.in", "qrco.de", "urlz.fr", "surl.li",
]);

export type LinkTrick =
  | { kind: "shortener" }
  | { kind: "punycode" }
  | { kind: "at_sign"; shownAs: string }
  | { kind: "raw_ip" }
  | { kind: "brand_subdomain"; brand: string; official: string };

export type LinkLook =
  | { kind: "official"; org: string; domain: string }
  | { kind: "lookalike"; org: string; official: string; reason: string }
  | { kind: "brand_mention"; org: string; official: string }
  | { kind: "unrelated" };

/** Tricks that make a link look like somewhere it isn't. Code only. */
export function linkTricks(l: FoundLink): LinkTrick[] {
  const t: LinkTrick[] = [];
  const reg = l.registrable ?? "";
  if (SHORTENERS.has(l.host) || SHORTENERS.has(reg)) t.push({ kind: "shortener" });
  if (/(^|\.)xn--/.test(l.host) || domainToUnicode(l.host) !== l.host || /[^\x00-\x7f]/.test(l.raw.split(/[/?#]/)[0])) t.push({ kind: "punycode" });
  // https://paypal.com@evil.example/ : everything before "@" is ignored by the browser.
  const at = l.raw.replace(/^[a-z]+:\/\//i, "").split(/[/?#]/)[0];
  if (at.includes("@")) t.push({ kind: "at_sign", shownAs: at.split("@")[0] });
  if (l.isIp) t.push({ kind: "raw_ip" });
  // paypal.com.account-check.info: a real brand's address used as the first part of someone else's.
  if (l.registrable) {
    const sub = l.host.slice(0, Math.max(0, l.host.length - l.registrable.length - 1));
    if (sub) {
      for (const o of OFFICIAL_DOMAINS) {
        if (l.registrable === o.domain || l.registrable.endsWith("." + o.domain)) continue;
        const oLabel = o.domain.split(".")[0];
        const parts = sub.split(/[.-]/);
        if ((sub.includes(o.domain) || (oLabel.length >= 4 && parts.includes(oLabel)))) {
          t.push({ kind: "brand_subdomain", brand: o.org, official: o.domain });
          break;
        }
      }
    }
  }
  return t;
}

export function linkLook(l: FoundLink): LinkLook {
  if (!l.registrable) return { kind: "unrelated" };
  const c = compareToOfficial(l.registrable);
  if (c.kind === "official") return { kind: "official", org: c.official.org, domain: c.official.domain };
  if (c.kind === "lookalike") return { kind: "lookalike", org: c.official.org, official: c.official.domain, reason: c.reason };
  if (c.kind === "brand_mention") return { kind: "brand_mention", org: c.official.org, official: c.official.domain };
  return { kind: "unrelated" };
}
