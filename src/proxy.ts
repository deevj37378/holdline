import { NextResponse, type NextRequest } from "next/server";

/**
 * Per-request nonce CSP. No third-party origins at all: fonts are self-hosted,
 * the AI is called only from the server, RDAP is fetched server-side.
 * Share pages (/s/...) additionally get no-referrer and noindex.
 */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // Scheduled jobs are private functions run only by Vercel's scheduler; from outside they don't exist.
  // The one exception: Vercel Queues delivering to its consumer. It only ever receives an ID, and a
  // forged delivery can't do anything early: advance() moves an ask on only after its 10 minutes, and a
  // reminder is sent only once and only when it's due.
  const queueDelivery =
    path === "/api/jobs/queue" && request.method === "POST" && (request.headers.get("content-type") ?? "").includes("application/cloudevents+json") && /^com\.vercel\.queue\./.test(request.headers.get("ce-type") ?? "");
  if (path.startsWith("/api/jobs/") && !queueDelivery) return new NextResponse("Not found", { status: 404 });
  // Pages only take POSTs that are server actions. Anything else gets a real 404, not a page.
  if (request.method === "POST" && !request.headers.has("next-action") && path !== "/share" && !queueDelivery) return new NextResponse("Not found", { status: 404 });
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // Style attributes are set by Next.js internals (route announcer, dev tools); scripts stay nonce-only.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self' https://api.pwnedpasswords.com",
    // 'strict-dynamic' ignores 'self' in script-src, so the push-only service worker needs its own line.
    "worker-src 'self'",
    "manifest-src 'self'",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);

  // Pages whose URL carries a secret token or private content.
  if (/^\/(s|join|asks)\//.test(request.nextUrl.pathname)) {
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

export const config = {
  matcher: [
    "/api/jobs/:path*",
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico|fonts/).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
