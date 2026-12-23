"use client";

import { useMemo, useSyncExternalStore } from "react";
import { buildHelp, parseProgress, stepsTaken } from "@/lib/emergency/happened";

const read = () => {
  try {
    return localStorage.getItem("holdline.help");
  } catch {
    return null;
  }
};
const noop = () => () => {};

/** Steps marked in Help now on this device, added to a recovery file. Read on the device; never sent to the server. */
export function HelpStepsTaken() {
  const raw = useSyncExternalStore(noop, read, () => null);
  const taken = useMemo(() => {
    const p = parseProgress(raw);
    if (!p) return [];
    return stepsTaken(buildHelp({ country: p.country ?? "OTHER", happened: p.happened, method: p.method }), p);
  }, [raw]);
  if (!taken.length) return null;
  return (
    <section>
      <h2 className="text-[1.2rem] font-bold">Steps taken (from Help now on this device)</h2>
      <ul className="mt-2 grid list-disc gap-1 pl-6">
        {taken.map((t) => (
          <li key={t.title}>
            <span className="font-semibold">{new Date(t.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}:</span> {t.title} ({t.state === "done" ? "done" : "couldn't do yet"})
          </li>
        ))}
      </ul>
    </section>
  );
}
