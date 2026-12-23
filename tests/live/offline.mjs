// Live proof for stage 3.4: after one visit, Help now works in flight mode; no other page is stored.
import { chromium } from "@playwright/test";

const BASE = process.env.BASE ?? "https://holdline-pi.vercel.app";
const shots = process.argv[2] ?? "screenshots/live-offline";
const browser = await chromium.launch();
for (const vp of [{ width: 375, height: 812 }, { width: 1280, height: 900 }]) {
  const ctx = await browser.newContext({ viewport: vp, baseURL: BASE });
  const page = await ctx.newPage();
  await page.goto("/emergency");
  await page.getByText("This page now works on this phone even without the internet.").waitFor();
  await page.waitForTimeout(3000);
  await ctx.setOffline(true);
  await page.goto("/emergency");
  await page.getByLabel("I gave a code sent to my phone").check();
  await page.getByLabel("My email or social media account was taken over").check();
  await page.getByRole("button", { name: "Show me what to do" }).click();
  await page.getByRole("button", { name: "United States" }).click();
  await page.locator("#now-h").waitFor();
  const titles = [];
  for (let i = 0; i < 20; i++) {
    const h = page.locator("#now-h");
    const t = await h.innerText();
    titles.push(t);
    if (t.startsWith("You've been through")) break;
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await page.waitForFunction((prev) => document.querySelector("#now-h")?.textContent !== prev, t);
  }
  await page.getByRole("button", { name: "Show my record" }).click();
  await page.screenshot({ path: `${shots}-${vp.width}.png`, fullPage: true });
  const other = await page
    .goto("/pay")
    .then(async (r) => `${r?.status() ?? "none"} ${await page.locator("h1").innerText().catch(() => "")} | link: ${await page.getByRole("link", { name: "Help now works offline" }).isVisible()}`)
    .catch((e) => "failed: " + String(e.message).split("\n")[0]);
  console.log(vp.width, "offline steps:", titles.join(" | "));
  console.log(vp.width, "/pay offline:", other);
  await ctx.close();
}
await browser.close();
