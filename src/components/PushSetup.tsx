"use client";

import { useEffect, useState } from "react";
import { removePushAction, savePushAction, testPushAction } from "@/app/people/actions";
import { useT } from "./LangProvider";

type State = "loading" | "server_off" | "unsupported" | "ios_needs_home" | "denied" | "off" | "on" | "working";

function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function isIos() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** Turns alerts on for this phone. On iPhone that only works from the Home Screen, so it guides them there first. */
export function PushSetup({ vapidKey, who }: { vapidKey: string | null; who: "holder" | "contact" | "both" | "reminder" }) {
  const [state, setState] = useState<State>("loading");
  const [msg, setMsg] = useState<string | null>(null);
  const t = useT();

  useEffect(() => {
    (async () => {
      // Nothing this phone can do will help if HoldLine itself can't send alerts: say that first.
      if (!vapidKey) return setState("server_off");
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) return setState(isIos() && !isStandalone() ? "ios_needs_home" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, [vapidKey]);

  async function turnOn() {
    if (!vapidKey) return setMsg("Alerts aren't set up on HoldLine's side yet. Use the WhatsApp or text message link instead.");
    setState("working");
    setMsg(null);
    try {
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState(perm === "denied" ? "denied" : "off");
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(vapidKey) }));
      const r = await savePushAction(JSON.parse(JSON.stringify(sub)));
      if (!r.ok) {
        setMsg(r.error);
        return setState("off");
      }
      setState("on");
    } catch {
      setMsg("Alerts couldn't be turned on in this browser. You can still use the WhatsApp or text message link.");
      setState("off");
    }
  }

  async function turnOff() {
    setState("working");
    setMsg(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushAction(sub.endpoint);
        await sub.unsubscribe().catch(() => {});
      }
      setState("off");
    } catch {
      setMsg("Alerts couldn't be turned off just now. Please try again.");
      setState("on");
    }
  }

  async function test() {
    setMsg("Sending…");
    const r = await testPushAction().catch(() => ({ ok: false as const, error: "It couldn't be sent. Check your connection and try again." }));
    setMsg(!r.ok ? r.error : r.status === "sent" ? "Sent. It should appear in a few seconds. If it doesn't, check this phone's notification settings for HoldLine." : "It couldn't be sent. Try turning alerts off and on again.");
  }

  const why =
    who === "reminder"
      ? t("Your reminder arrives as an alert, so alerts need to be on for this phone.")
      : who === "holder"
        ? t("So you see straight away when someone answers you.")
        : t("So you know straight away when someone asks for your help. The alert never shows what the message says.");

  return (
    <section aria-labelledby="push-h" className="card grid gap-3 p-5">
      <h2 id="push-h" className="text-[1.4rem] font-bold">{t("Alerts on this phone")}</h2>
      <p className="text-ink-soft">{why}</p>
      {state === "loading" && <p role="status">{t("Checking this phone…")}</p>}
      {state === "ios_needs_home" && (
        <div className="grid gap-2">
          <p className="font-semibold">{t("On iPhone, alerts only work once HoldLine is on your Home Screen:")}</p>
          <ol className="grid list-decimal gap-2 pl-6">
            <li>{t("Open this page in Safari. Tap the Share button (a square with an arrow pointing up).")}</li>
            <li>{t("Scroll down and tap “Add to Home Screen”, then “Add”.")}</li>
            <li>{t("Open HoldLine from its new icon on your Home Screen.")}</li>
            <li>{t("Come back to My people and turn alerts on.")}</li>
          </ol>
          <p className="text-ink-soft">{t("This needs iOS 16.4 or later. Until then, the WhatsApp and text message links still work.")}</p>
        </div>
      )}
      {state === "server_off" && <p>{t("Alerts aren't set up on HoldLine's side yet. Use the WhatsApp or text message link instead.")}</p>}
      {state === "unsupported" && <p>{t("This browser can't show alerts. The WhatsApp and text message links still work.")}</p>}
      {state === "denied" && (
        <p>
          {t("Alerts are blocked for HoldLine. On iPhone: open Settings, then Notifications, then HoldLine, and turn on Allow Notifications. On Android: open Settings, then Apps, then your browser, then Notifications, and allow them. Then come back here.")}
        </p>
      )}
      {state === "off" && (
        <button type="button" className="btn btn-primary btn-big justify-self-start" onClick={turnOn}>
          {t("Turn on alerts")}
        </button>
      )}
      {state === "working" && <p role="status">{t("One moment…")}</p>}
      {state === "on" && (
        <div className="grid gap-3">
          <p className="font-semibold">✓ {t("Alerts are on for this phone.")}</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-quiet btn-big" onClick={test}>
              {t("Send me a test alert")}
            </button>
            <button type="button" className="btn btn-quiet btn-big" onClick={turnOff}>
              {t("Turn off")}
            </button>
          </div>
        </div>
      )}
      {msg && (
        <p role="status">
          {t(msg)}
        </p>
      )}
    </section>
  );
}
