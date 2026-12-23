/* HoldLine service worker.
   1. Alerts (push).
   2. Help now offline: it stores exactly one page, "/emergency" with no query (which never holds
      anyone's details), plus the public, content-hashed files that page loads. It answers no other
      request: every other page, and "/emergency?case=…", always goes to the network and is never stored. */
const HELP_CACHE = "holdline-help-v1";
const HELP_PATH = "/emergency";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("holdline-") && k !== HELP_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

const isHelpPage = (url) => url.origin === self.location.origin && url.pathname === HELP_PATH && url.search === "";
const isStatic = (url) => url.origin === self.location.origin && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/fonts/"));

/** Fetches /emergency, stores it, and stores the static files it names. */
async function cacheHelp() {
  const res = await fetch(HELP_PATH, { credentials: "omit", cache: "no-store" });
  if (!res.ok || res.redirected) return;
  const cache = await caches.open(HELP_CACHE);
  const html = await res.clone().text();
  await cache.put(HELP_PATH, res);
  const files = new Set();
  for (const m of html.matchAll(/["'(](\/(?:_next\/static|fonts)\/[^"'()\s\\]+)/g)) files.add(m[1]);
  await Promise.all(
    [...files].map((f) =>
      fetch(f)
        .then((r) => (r.ok ? cache.put(f, r) : null))
        .catch(() => null),
    ),
  );
}

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "cache-help") e.waitUntil(cacheHelp().catch(() => {}));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (req.mode === "navigate" && isHelpPage(url)) {
    // Network first, so it's always current; the stored copy only when offline.
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) e.waitUntil(cacheHelp().catch(() => {}));
          return res;
        })
        .catch(() => caches.open(HELP_CACHE).then((c) => c.match(HELP_PATH)).then((r) => r || Response.error())),
    );
    return;
  }
  if (isStatic(url))
    e.respondWith(
      caches
        .open(HELP_CACHE)
        .then((c) => c.match(url.pathname + url.search))
        .then((hit) => hit || fetch(req)),
    );
});

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {}
  const url = typeof d.url === "string" && /^\/(?![\/\\])/.test(d.url) ? d.url : "/";
  e.waitUntil(
    self.registration.showNotification(d.title || "HoldLine", {
      body: d.body || "Someone would like your help",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: d.tag,
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin);
  // Only ever open our own pages.
  const url = target.origin === self.location.origin ? target.href : self.location.origin + "/";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) if (c.url === url && "focus" in c) return c.focus();
      return self.clients.openWindow(url);
    }),
  );
});
