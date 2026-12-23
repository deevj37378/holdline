import "server-only";
import { headers } from "next/headers";

/**
 * Client address for rate limiting (Vercel sets x-forwarded-for). IPv6 is grouped by /64,
 * because one household or phone usually controls a whole /64.
 */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  const xff = h.get("x-forwarded-for");
  const ip = (xff ? xff.split(",")[0].trim() : h.get("x-real-ip"))?.slice(0, 64) ?? null;
  return ip ? rateKeyForIp(ip) : null;
}

export function rateKeyForIp(ip: string): string {
  if (!ip.includes(":") || /^::ffff:\d+\.\d+\.\d+\.\d+$/i.test(ip)) return ip.replace(/^::ffff:/i, "");
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail !== undefined && tail ? tail.split(":") : [];
  const groups = tail !== undefined ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right] : left;
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/** The site's own origin, for building share links. */
export async function siteOrigin(): Promise<string> {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL.replace(/\/$/, "");
  // In production, never build share links from request headers (host header injection).
  if (process.env.NODE_ENV === "production") throw new Error("BETTER_AUTH_URL must be set in production");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
