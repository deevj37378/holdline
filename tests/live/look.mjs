// Manual: node tests/live/look.mjs /path [/path2 ...] — screenshots the live site at 375×812 and 1280×900.
import { chromium } from "@playwright/test";
const base = process.env.LIVE_URL ?? "https://holdline-pi.vercel.app";
const b = await chromium.launch();
for (const [name, vp] of [["phone", { width: 375, height: 812 }], ["desktop", { width: 1280, height: 900 }]]) {
  const p = await b.newPage({ viewport: vp, isMobile: name === "phone" });
  for (const path of process.argv.slice(2)) {
    await p.goto(base + path);
    const file = `screenshots/live${path.replace(/[^a-z0-9]+/gi, "-")}-${name}.png`;
    await p.screenshot({ path: file });
    console.log(file);
  }
}
await b.close();
