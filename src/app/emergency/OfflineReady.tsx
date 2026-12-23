"use client";

import { useEffect, useState } from "react";

/** Registers the service worker so this page (and only this page) works later without a connection. */
export function OfflineReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        reg.active?.postMessage({ type: "cache-help" });
        setReady(true);
      })
      .catch(() => {});
  }, []);
  return ready ? <p className="mt-6 text-[0.95rem] text-ink-soft">This page now works on this phone even without the internet.</p> : null;
}
