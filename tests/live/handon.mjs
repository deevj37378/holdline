// Live proof for F5: with the older person's page closed, the second person is asked after 10 minutes.
// Uses three "Test" accounts with made-up content. Prints the ask ID so the accounts can be deleted afterwards.
import { chromium } from "@playwright/test";

const BASE = process.env.BASE ?? "https://holdline-pi.vercel.app";
const browser = await chromium.launch();
const mk = async () => (await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, baseURL: BASE })).newPage();
const holder = await mk();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function addPerson(name) {
  const p = await mk();
  await holder.goto("/people");
  await holder.getByRole("button", { name: /Add someone/ }).first().click();
  await holder.getByLabel("What do you call them? (for example Anna)").fill(name);
  await holder.getByLabel("What do they call you? (for example Mum)").fill("Test");
  await holder.getByRole("button", { name: "Make the link" }).click();
  const sr = await holder.locator(".sr-only", { hasText: "Link:" }).textContent();
  const url = sr.replace(/^.*Link:\s*/, "").trim();
  await p.goto(new URL(url).pathname);
  await p.getByRole("button", { name: /^Accept/ }).click();
  await p.getByText("One more step").waitFor();
  const code = ((await p.getByRole("status").locator("p[aria-label]").textContent()) ?? "").replace(/\D/g, "");
  await holder.goto("/people");
  await holder.getByLabel(`The code ${name} reads to you`).fill(code);
  await holder.getByRole("button", { name: `Confirm ${name}` }).click();
  await holder.getByRole("button", { name: `Ask ${name}: are you contacting me right now?` }).waitFor();
  log("added", name);
  return p;
}

const a = await addPerson("Test A");
const b = await addPerson("Test B");

await holder.goto("/pay");
const tap = (n) => holder.getByRole("button", { name: n, exact: true }).click();
await tap("A company, shop, landlord or tradesperson");
await tap("I'm not sure");
await tap("A bank transfer");
await tap("A bill, an invoice or work done");
await tap("The person or company I'm paying");
await tap("No website");
for (const ans of ["No", "No", "Yes", "Yes"]) {
  await holder.locator("legend").first().waitFor();
  await tap(ans);
}
await holder.locator("#result-h").waitFor();
await holder.getByRole("button", { name: "Ask Test A" }).click();
await holder.waitForURL(/\/asks\//);
const askId = holder.url().split("/asks/")[1];
log("asked Test A; ask", askId);
await holder.context().close();
log("holder's page closed");

const sees = async (p) => {
  await p.goto("/people");
  return p.getByRole("link", { name: /Test would like your help/ }).isVisible();
};
log("A sees it:", await sees(a), "B sees it:", await sees(b));
await new Promise((r) => setTimeout(r, 60_000));
log("after 1 min, B sees it:", await sees(b));
const deadline = Date.now() + 20 * 60_000;
while (Date.now() < deadline) {
  await new Promise((r) => setTimeout(r, 60_000));
  if (await sees(b)) {
    log("B is asked now");
    break;
  }
  log("B not asked yet");
}
await b.screenshot({ path: "screenshots/live-handon-b.png", fullPage: true });
await browser.close();
