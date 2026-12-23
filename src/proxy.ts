import { NextResponse, type NextRequest } from "next/server";

/**
 * Per-request nonce CSP. No third-party origins at all: fonts are self-hosted,
 * the AI is called only from the server, RDAP is fetched server-side.
 * Share pages (/s/...) additionally get no-referrer and noindex.
 */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // Scheduled jobs are private functions run only by Vercel's scheduler; from outside they don't exist.
  // Queue deliveries arrive the same private way (a queue/v2beta trigger in vercel.json), not through here.
  if (path.startsWith("/api/jobs/")) return new NextResponse("Not found", { status: 404 });
  // A share from Android normally never gets here: the service worker catches it on the phone. If the worker
  // wasn't ready, the body is not read or kept; the person is sent to a page that asks them to paste instead.
  if (request.method === "POST" && path === "/share" && !request.headers.has("next-action"))
    return NextResponse.redirect(new URL("/share?paste=1", request.url), 303);
  // Pages only take POSTs that are server actions. Anything else gets a real 404, not a page.
  // The one exception: the home page's Check form, posted by the browser before the page's JavaScript has loaded.
  // Next.js reads the server action from the form body and checks it (and the Origin) itself.
  const earlyCheck = path === "/" && (request.headers.get("content-type") ?? "").startsWith("multipart/form-data");
  if (request.method === "POST" && !request.headers.has("next-action") && !earlyCheck) return new NextResponse("Not found", { status: 404 });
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
