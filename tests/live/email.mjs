// Section 6 journey 11 on the live site: a made-up email is forwarded to a Test account's HoldLine address and its result arrives.
// Prints the Test account's address; send a made-up email to it (only our own receiving domain, never a person).
// Run: node tests/live/email.mjs, then send the email within 4 minutes.
import { chromium } from "@playwright/test";

const BASE = process.env.BASE ?? "https://holdline-pi.vercel.app";
const b = await chromium.launch();
const ctx = await b.newContext({ baseURL: BASE, viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
const out = [];
try {
  await p.goto("/email");
  await p.getByRole("button", { name: "Continue without an account" }).click();
  const box = p.getByLabel("Your forwarding address");
  await box.waitFor({ timeout: 20_000 });
  const address = (await box.innerText()).trim();
  out.push(`address shown: ${/^[a-z0-9]{14}@/.test(address)}`);
  // Resend's free plan only sends test mail to the account owner, so the made-up email is sent from a mail app:
  // the address is printed (it belongs to a Test account deleted at the end) and the script waits for the result.
  console.log(`SEND TO: ${address}`);
  const t = Date.now();
  let head = "";
  for (let i = 0; i < 48 && !head; i++) {
    await p.waitForTimeout(5000);
    await p.reload();
    head = (await p.locator("main li.card p.font-bold").first().innerText({ timeout: 2000 }).catch(() => "")).trim();
  }
  out.push(`result arrived after ${((Date.now() - t) / 1000).toFixed(0)} s: "${head}"`);
  const q = await p.getByText("Did you mean to make this payment?").isVisible().catch(() => false);
  out.push(`payment question shown: ${q}`);
  if (q) {
    await p.getByRole("button", { name: "No", exact: true }).click();
    await p.waitForURL(/\/emergency/, { timeout: 15_000 });
    out.push(`"No" opens Help now: ${p.url().endsWith("/emergency")}`);
  }
  await p.goto("/email");
  await p.screenshot({ path: "screenshots/live-journey-11-375.png", fullPage: true });
  const page = await p.locator("main").innerText();
  out.push(`email words on the page: ${/6 digit code|J SMITH|testbank-secure-alerts/.test(page)}`);
  if (!/^Stop/.test(head)) process.exitCode = 1;
} catch (e) {
  out.push(`FAILED: ${e.message.split("\n")[0]}`);
  await p.screenshot({ path: "screenshots/live-journey-11-fail.png", fullPage: true }).catch(() => {});
  process.exitCode = 1;
} finally {
  await p.goto("/account");
  await p.getByRole("button", { name: "Delete my account" }).click().catch(() => {});
  await p.getByLabel("Type DELETE to confirm").fill("DELETE").catch(() => {});
  await p.getByRole("button", { name: "Delete everything now" }).click().catch(() => {});
  out.push(`test account deleted: ${await p.waitForURL(/deleted=1/, { timeout: 15_000 }).then(() => true, () => false)}`);
}
console.log(out.join("\n"));
await b.close();
