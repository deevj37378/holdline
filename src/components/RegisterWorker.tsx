"use client";

import { useEffect } from "react";

/** Registers the service worker on every visit, so sharing from Android and the offline Help now work once installed. */
export function RegisterWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
  return null;
}
