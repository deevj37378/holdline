import type { NextConfig } from "next";

/**
 * Cache Components is off: nearly every page here is per-user and the strict
 * nonce-based CSP needs dynamic rendering anyway (see docs/DECISIONS.md).
 * Static security headers live here; the CSP (with a per-request nonce) is set
 * in src/proxy.ts.
 */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // Browser tests run their own server in .next-e2e, so they never touch a running dev server.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: false,
  partialPrefetching: false,
  poweredByHeader: false,
  serverExternalPackages: ["postgres"],
  // Screenshots (4 MB total) travel to a server action; the base64 is never stored.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
