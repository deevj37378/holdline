"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { APPLE_HOME_SCREEN, CHROME_INSTALL } from "@/lib/install-sources";
import { qrMatrix, qrSvgPath } from "@/lib/qr";

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type Kind = "iphone" | "android" | "other";

const noop = () => () => {};
const kindNow = (): Kind => {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "iphone";
  if (/Android/.test(ua)) return "android";
  return "other";
};
const standaloneNow = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

const Src = ({ s }: { s: { url: string; title: string; checkedOn: string } }) => (
  <p className="text-[0.85rem] text-ink-faint">
    Source:{" "}
    <a href={s.url} target="_blank" rel="noopener noreferrer">
      {s.title}
    </a>{" "}
    (checked {s.checkedOn})
  </p>
);

const originNow = () => window.location.origin;

/** A QR code for this page, drawn by our own code: the address never goes to a QR service. */
function InstallQr() {
  const origin = useSyncExternalStore(noop, originNow, () => "");
  if (!origin) return null;
  const url = `${origin}/install`;
  const { path, size } = qrSvgPath(qrMatrix(url));
  return (
    <section aria-labelledby="qr-h" className="card grid justify-items-start gap-3 p-5">
      <h2 id="qr-h" className="text-[1.4rem] font-bold">On a computer? Open this page on your phone</h2>
      <p>Point your phone&apos;s camera at this square. Tap the link that appears, then follow the steps for your phone.</p>
      <svg role="img" aria-label={`QR code for ${url}`} viewBox={`0 0 ${size} ${size}`} width="232" height="232" shapeRendering="crispEdges" className="rounded bg-white">
        <rect width={size} height={size} fill="#fff" />
        <path d={path} fill="#000" />
      </svg>
      <p className="text-ink-soft">
        Or type this into your phone&apos;s browser: <span className="font-mono">{url.replace(/^https?:\/\//, "")}</span>
      </p>
    </section>
  );
}

/** Uses the browser's real install prompt where there is one; otherwise the official steps for that phone. */
export function InstallGuide() {
  const detected = useSyncExternalStore(noop, kindNow, () => "other" as Kind);
  const installed = useSyncExternalStore(noop, standaloneNow, () => false);
  const [chosen, setChosen] = useState<Kind | null>(null);
  const [prompt, setPrompt] = useState<BIP | null>(null);
  const [done, setDone] = useState(false);
  const kind = chosen ?? detected;

  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      setPrompt(e as BIP);
    };
    const ok = () => setDone(true);
    window.addEventListener("beforeinstallprompt", on);
    window.addEventListener("appinstalled", ok);
    return () => {
      window.removeEventListener("beforeinstallprompt", on);
      window.removeEventListener("appinstalled", ok);
    };
  }, []);

  if (installed || done) return <p className="card p-5 text-[1.2rem] font-semibold">✓ HoldLine is on this phone. Open it from its icon on your Home Screen.</p>;

  return (
    <div className="grid gap-5">
      {prompt && (
        <button
          type="button"
          className="btn btn-primary btn-big justify-self-start"
          onClick={async () => {
            await prompt.prompt();
            const r = await prompt.userChoice;
            if (r.outcome === "accepted") setDone(true);
            setPrompt(null);
          }}
        >
          Put HoldLine on this phone
        </button>
      )}
      <div className="flex flex-wrap gap-3" role="group" aria-label="Which phone?">
        {(["iphone", "android"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} className={`btn btn-big ${kind === k ? "btn-primary" : "btn-quiet"}`} onClick={() => setChosen(k)}>
            {k === "iphone" ? "iPhone" : "Android"}
          </button>
        ))}
      </div>
      {kind === "iphone" && (
        <section aria-labelledby="ios-h" className="card grid gap-3 p-5">
          <h2 id="ios-h" className="text-[1.4rem] font-bold">On iPhone</h2>
          <ol className="grid list-decimal gap-2 pl-6">
            <li>Open this page in the Safari app.</li>
            <li>Tap the Share button (a square with an arrow pointing up). On some iPhones, tap the Page Menu button first, then Share.</li>
            <li>Scroll down and tap Add to Home Screen. If it isn&apos;t there, scroll to the bottom, tap Edit Actions, then add it.</li>
            <li>Tap Add.</li>
          </ol>
          <p>Then open HoldLine from its new icon. Alerts from HoldLine only work when it&apos;s opened this way.</p>
          <Src s={APPLE_HOME_SCREEN} />
        </section>
      )}
      {kind === "android" && (
        <section aria-labelledby="and-h" className="card grid gap-3 p-5">
          <h2 id="and-h" className="text-[1.4rem] font-bold">On Android</h2>
          {prompt && <p>The quickest way is the button above. Or:</p>}
          <ol className="grid list-decimal gap-2 pl-6">
            <li>Open this page in Chrome.</li>
            <li>Tap More (three dots) on the right of the address bar.</li>
            <li>Tap Install and create shortcut, or Add to home screen, then Install.</li>
            <li>Follow the instructions on the screen.</li>
          </ol>
          <p>Once it&apos;s installed, you can share a message to HoldLine from other apps.</p>
          <Src s={CHROME_INSTALL} />
        </section>
      )}
      {kind === "other" && (
        <>
          <p>Open this page on your phone to put HoldLine on it. On a computer, you can keep using it in the browser.</p>
          {!chosen && <InstallQr />}
        </>
      )}
    </div>
  );
}
