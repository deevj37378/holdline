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
  const files = new Set();
  for (const m of html.matchAll(/["'(](\/(?:_next\/static|fonts)\/[^"'()\s\\]+)/g)) files.add(m[1]);
  await Promise.all(
    [...files].map(async (f) => {
      if (await cache.match(f)) return;
      const r = await fetch(f).catch(() => null);
      if (r && r.ok) await cache.put(f, r);
    }),
  );
  await cache.put(HELP_PATH, res);
  // Keep only what the current page names, so old deploys' files don't pile up.
  for (const req of await cache.keys()) {
    const u = new URL(req.url);
    const key = u.pathname + u.search;
    if (key !== HELP_PATH && !files.has(key)) await cache.delete(req);
  }
}

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "cache-help") e.waitUntil(cacheHelp().catch(() => {}));
});

/* 3. Sharing from Android: the share sheet POSTs here. It's kept on the phone for a moment, then
   /share reads it and deletes it. Nothing reaches the server. */
const SHARE_CACHE = "holdline-share";
async function keepShare(req) {
  const form = await req.formData();
  const cache = await caches.open(SHARE_CACHE);
  for (const k of await cache.keys()) await cache.delete(k);
  const text = ["title", "text", "url"]
    .map((k) => String(form.get(k) || "").trim())
    .filter((x, i, all) => x && all.indexOf(x) === i)
    .join("\n")
    .slice(0, 10000);
  await cache.put("/__share/text", new Response(text, { headers: { "content-type": "text/plain" } }));
  const files = form.getAll("screenshots").filter((f) => f && typeof f === "object" && /^image\/(png|jpeg|webp)$/.test(f.type)).slice(0, 3);
  await Promise.all(files.map((f, i) => cache.put(`/__share/file/${i}`, new Response(f, { headers: { "content-type": f.type, "x-name": encodeURIComponent(f.name || `shared-${i}`) } }))));
  return Response.redirect("/share?shared=1", 303);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method === "POST" && url.origin === self.location.origin && url.pathname === "/share") {
    e.respondWith(keepShare(req).catch(() => Response.redirect("/share?paste=1", 303)));
    return;
  }
  if (req.method !== "GET") return;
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
