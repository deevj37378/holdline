import "server-only";
import { headers } from "next/headers";

/** Client IP for rate limiting (Vercel sets x-forwarded-for). */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  const xff = h.get("x-forwarded-for");
  return (xff ? xff.split(",")[0].trim() : h.get("x-real-ip"))?.slice(0, 64) ?? null;
}
