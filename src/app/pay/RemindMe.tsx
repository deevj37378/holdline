"use client";

import { useState } from "react";
import { remindAction } from "@/app/people/actions";

function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const inOneHour = () => Date.now() + 60 * 60_000;
function tomorrowMorning() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d.getTime();
}

/** A calendar file made on this phone: nothing is sent anywhere. */
function calendarFile(at: number) {
  const f = (t: number) => new Date(t).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HoldLine//Reminder//EN",
    "BEGIN:VEVENT",
    `UID:${crypto.randomUUID()}@holdline`,
    `DTSTAMP:${f(Date.now())}`,
    `DTSTART:${f(at)}`,
    `DTEND:${f(at + 15 * 60_000)}`,
    "SUMMARY:Have another look before you pay",
    "BEGIN:VALARM",
    "TRIGGER:PT0M",
    "ACTION:DISPLAY",
    "DESCRIPTION:Have another look before you pay",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "holdline-reminder.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

type State = { kind: "idle" } | { kind: "working" } | { kind: "set"; at: number } | { kind: "no_alerts"; at: number; why: string };

/** "Remind me in 1 hour / tomorrow morning": a real alert, sent even when HoldLine is closed. */
export function RemindMe({ vapidKey }: { vapidKey: string | null }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  async function remind(at: number) {
    setState({ kind: "working" });
    try {
      const can = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && vapidKey;
      if (!can) return setState({ kind: "no_alerts", at, why: "This browser can't show alerts from HoldLine." });
      if (Notification.permission === "denied") return setState({ kind: "no_alerts", at, why: "Alerts are blocked for HoldLine on this phone." });
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      // Asking for permission only happens here, after they tapped a reminder.
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState({ kind: "no_alerts", at, why: "Alerts aren't on for HoldLine on this phone." });
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(vapidKey) }));
      const r = await remindAction({ dueAt: at, sub: JSON.parse(JSON.stringify(sub)) });
      if (!r.ok) return setState({ kind: "no_alerts", at, why: r.error });
      setState({ kind: "set", at });
    } catch {
      setState({ kind: "no_alerts", at, why: "The reminder couldn't be set in this browser." });
    }
  }

  const when = (at: number) => new Date(at).toLocaleString(undefined, { weekday: "long", hour: "numeric", minute: "2-digit" });

  return (
    <section aria-labelledby="remind-h" className="card grid gap-3 p-5">
      <h2 id="remind-h" className="text-[1.3rem] font-bold">
        Not ready to decide?
      </h2>
      <p className="text-ink-soft">It&apos;s fine to wait. Real payments can almost always wait an hour.</p>
      {state.kind === "set" ? (
        <p role="status" className="font-semibold">
          ✓ We&apos;ll remind you on {when(state.at)}. The alert won&apos;t say anything about the payment.
        </p>
      ) : (
        <div className="grid gap-3 sm:flex sm:flex-wrap">
          <button type="button" className="btn btn-quiet btn-big" disabled={state.kind === "working"} onClick={() => remind(inOneHour())}>
            Remind me in 1 hour
          </button>
          <button type="button" className="btn btn-quiet btn-big" disabled={state.kind === "working"} onClick={() => remind(tomorrowMorning())}>
            Remind me tomorrow morning
          </button>
        </div>
      )}
      {state.kind === "working" && <p role="status">One moment…</p>}
      {state.kind === "no_alerts" && (
        <div role="status" className="grid gap-2">
          <p>{state.why} You can add the reminder to your calendar instead.</p>
          <button type="button" className="btn btn-primary btn-big justify-self-start" onClick={() => calendarFile(state.at)}>
            Add to my calendar
          </button>
        </div>
      )}
    </section>
  );
}
