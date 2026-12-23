// Manual: node tests/live/check.mjs "message" — runs one check on the live site and prints the result card and advice.
import { chromium } from "@playwright/test";
const base = process.env.LIVE_URL ?? "https://holdline-pi.vercel.app";
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 375, height: 812 }, isMobile: true });
await p.goto(base + "/");
await p.getByRole("textbox").first().fill(process.argv[2]);
const t0 = Date.now();
await p.getByRole("button", { name: "Check", exact: true }).click();
await p.locator("#result-h").waitFor({ timeout: 40000 });
console.log(`result in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log((await p.locator("main").innerText()).split("Read this aloud")[0].slice(0, 1500));
if (process.argv[3]) await p.screenshot({ path: process.argv[3], fullPage: true });
await b.close();
