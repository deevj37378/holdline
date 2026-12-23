"use client";
import { useSyncExternalStore } from "react";
import { COUNTRY_CODES, type CountryCode } from "@/lib/emergency/packs";

/** The person's country, remembered on this device only (never sent to the server). */
const KEY = "holdline.country";
const listeners = new Set<() => void>();

function read(): CountryCode | null {
  try {
    const v = localStorage.getItem(KEY);
    return v && (COUNTRY_CODES as readonly string[]).includes(v) ? (v as CountryCode) : null;
  } catch {
    return null;
  }
}

export function setCountry(c: CountryCode | null) {
  try {
    if (c) localStorage.setItem(KEY, c);
    else localStorage.removeItem(KEY);
  } catch {}
  for (const l of listeners) l();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function useCountry(): CountryCode | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
