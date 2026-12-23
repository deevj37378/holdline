"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};
const OPTS: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" };

/** A date in the phone's own time zone. The server can't know it, so it shows the date only until the phone takes over. */
export function LocalTime({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    noop,
    () => new Date(iso).toLocaleString(undefined, OPTS),
    () => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }),
  );
  return <time dateTime={iso}>{text}</time>;
}
