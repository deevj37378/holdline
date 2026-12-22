import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { domainToASCII } from "node:url";

/**
 * Registration date through RDAP. Hardening:
 *  - fixed starting host (rdap.org bootstrap), https only
 *  - redirects followed manually (max 3), each target must be https and resolve to a public address
 *  - 4 s timeout, 256 KB response cap, no cookies or credentials
 *  - never touches the suspicious site itself
 */
const START = "https://rdap.org/domain/";
const MAX_BYTES = 256 * 1024;
const TIMEOUT_MS = 4000;

export type RdapResult =
  | { ok: true; registeredOn: string | null; registrar: string | null; rdapUrl: string }
  | { ok: false; reason: "not_found" | "unavailable" | "blocked" | "invalid" | "reserved" };

export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)) ||
      (a === 192 && b === 0) || a >= 224
    );
  }
  const v = ip.toLowerCase();
  return (
    v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") ||
    v.startsWith("fea") || v.startsWith("feb") || v.startsWith("fec") || v.startsWith("fed") || v.startsWith("fee") || v.startsWith("fef") ||
    v.startsWith("::ffff:") || v.startsWith("64:ff9b:") || v.startsWith("2002:") || /^::\d+\.\d+\.\d+\.\d+$/.test(v)
  );
}

async function hostIsPublic(host: string): Promise<boolean> {
  if (isIP(host)) return !isPrivateAddress(host);
  try {
    const addrs = await lookup(host, { all: true });
    return addrs.length > 0 && addrs.every((a) => !isPrivateAddress(a.address));
  } catch {
    return false;
  }
}

async function readCapped(res: Response): Promise<string | null> {
  if (!res.body) return null;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export async function rdapLookup(registrable: string, fetchImpl: typeof fetch = fetch): Promise<RdapResult> {
  if (registrable.endsWith(".example")) return { ok: false, reason: "reserved" };
  const ascii = domainToASCII(registrable); // look-alikes in other alphabets are looked up by their punycode
  if (!ascii || !/^[a-z0-9.-]+$/.test(ascii)) return { ok: false, reason: "invalid" };
  let url = START + encodeURIComponent(ascii);
  for (let hop = 0; hop < 4; hop++) {
    const u = new URL(url);
    if (u.protocol !== "https:" || (u.port && u.port !== "443") || u.username || u.password) return { ok: false, reason: "blocked" };
    if (hop > 0 && !(await hostIsPublic(u.hostname))) return { ok: false, reason: "blocked" };
    let res: Response;
    try {
      res = await fetchImpl(url, {
        redirect: "manual",
        credentials: "omit",
        headers: { accept: "application/rdap+json, application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      return { ok: false, reason: "unavailable" };
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) return { ok: false, reason: "unavailable" };
      url = new URL(loc, url).toString();
      continue;
    }
    if (res.status === 404) return { ok: false, reason: "not_found" };
    if (!res.ok) return { ok: false, reason: "unavailable" };
    const body = await readCapped(res);
    if (!body) return { ok: false, reason: "unavailable" };
    try {
      return { ok: true, ...parseRdap(JSON.parse(body)), rdapUrl: url };
    } catch {
      return { ok: false, reason: "unavailable" };
    }
  }
  return { ok: false, reason: "blocked" };
}

type RdapJson = { events?: { eventAction?: string; eventDate?: string }[]; entities?: { roles?: string[]; vcardArray?: unknown }[] };

export function parseRdap(j: RdapJson): { registeredOn: string | null; registrar: string | null } {
  const reg = j.events?.find((e) => e.eventAction === "registration")?.eventDate ?? null;
  const date = reg && !Number.isNaN(Date.parse(reg)) ? new Date(reg).toISOString().slice(0, 10) : null;
  let registrar: string | null = null;
  const ent = j.entities?.find((e) => e.roles?.includes("registrar"));
  const vcard = ent?.vcardArray as [string, [string, unknown, string, string][]] | undefined;
  const fn = vcard?.[1]?.find((f) => f[0] === "fn");
  if (fn && typeof fn[3] === "string") registrar = fn[3].slice(0, 120);
  return { registeredOn: date, registrar };
}
