import "server-only";
import { headers } from "next/headers";

/** Client IP for rate limiting (Vercel sets x-forwarded-for). */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  const xff = h.get("x-forwarded-for");
  return (xff ? xff.split(",")[0].trim() : h.get("x-real-ip"))?.slice(0, 64) ?? null;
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
