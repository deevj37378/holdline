// Stage 8.5 on the live site: on a slow phone connection (Chrome's "Slow 3G": 400 kbit/s, 400 ms), how long
// until the home screen can be used (the box takes text and Check is ready). Cold cache, then warm.
import { chromium } from "@playwright/test";

const BASE = process.env.BASE ?? "https://holdline-pi.vercel.app";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send("Network.enable");
await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 400, downloadThroughput: (400 * 1024) / 8, uploadThroughput: (400 * 1024) / 8 });
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
for (const run of ["cold", "warm"]) {
  const t = Date.now();
  await page.goto(BASE + "/", { waitUntil: "commit" });
  await page.getByRole("textbox", { name: "What do you want to check?" }).waitFor();
  const shown = Date.now() - t;
  // Usable: React has hydrated, so typing and Check work.
  await page.waitForFunction(() => {
    const ta = document.querySelector("textarea");
    return ta && Object.keys(ta).some((k) => k.startsWith("__reactProps"));
  });
  console.log(run, "box shown and Check works (plain form):", shown, "ms; all extras ready:", Date.now() - t, "ms");
}
await browser.close();
