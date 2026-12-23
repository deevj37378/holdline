/**
 * Push endpoints come from the browser, so they're untrusted. Only https URLs on
 * the browsers' own push services are accepted: otherwise our server could be
 * made to send requests to internal or arbitrary addresses.
 */
const HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^[a-z0-9-]+\.push\.services\.mozilla\.com$/, /^web\.push\.apple\.com$/, /^[a-z0-9-]+\.push\.apple\.com$/, /^[a-z0-9-]+\.notify\.windows\.com$/];

export function validPushEndpoint(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length > 1000) return false;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return false;
  return HOSTS.some((h) => h.test(u.hostname));
}

const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;
/** The browser's keys: p256dh is a 65-byte point (87 chars), auth is 16 bytes (22 chars). */
export function validKeys(k: unknown): k is { p256dh: string; auth: string } {
  if (!k || typeof k !== "object") return false;
  const { p256dh, auth } = k as Record<string, unknown>;
  return typeof p256dh === "string" && typeof auth === "string" && B64URL.test(p256dh) && B64URL.test(auth) && p256dh.length >= 80 && p256dh.length <= 100 && auth.length >= 20 && auth.length <= 30;
}
