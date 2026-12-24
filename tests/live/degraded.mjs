// Section 6 journey 14, on a local copy: with one service switched off, everything else still works and says what wasn't checked.
// Run against a local production server started with that service's keys blanked:
//   node tests/live/degraded.mjs http://localhost:3200 ai|safebrowsing|push
import { chromium } from "@playwright/test";

const [base, off] = process.argv.slice(2);
const b = await chromium.launch();
const ctx = await b.newContext({ baseURL: base, viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
const out = [];
const note = (k, v) => out.push(`${k}: ${v}`);
const checkList = async () => {
  await p.getByText("What we checked and couldn't check").click();
  return (await p.locator("main").innerText()).split("What we checked and couldn't check")[1].split("We never open links")[0].replace(/\n+/g, " | ").trim();
};

try {
  // A message.
  await p.goto("/");
  await p.getByRole("textbox").first().fill("Test Bank fraud team: move your savings to a safe account today. Don't tell the branch. Go to https://testbank-secure-transfer.com now.");
  await p.getByRole("button", { name: "Check", exact: true }).click();
  await p.locator("#result-h").waitFor({ timeout: 30_000 });
  note("message result", (await p.locator("#result-h").innerText()).trim());
  note("checks", await checkList());

  // A call and a payment (no AI, no links).
  await p.goto("/");
  await p.getByRole("button", { name: "Someone called me" }).click();
  await p.getByRole("button", { name: "My bank" }).click();
  await p.getByLabel("To move my money somewhere to keep it safe").check();
  await p.getByRole("button", { name: "Next", exact: true }).click();
  await p.getByRole("button", { name: "Yes", exact: true }).click();
  await p.getByRole("button", { name: "No", exact: true }).click();
  await p.getByRole("button", { name: "They called me" }).click();
  await p.locator("#result-h").waitFor();
  note("call result", (await p.locator("#result-h").innerText()).trim());

  // Help now.
  await p.goto("/emergency");
  await p.getByLabel("I paid, or sent money").check();
  await p.getByRole("button", { name: "Show me what to do" }).click();
  await p.getByRole("button", { name: "Bank transfer" }).click();
  await p.getByRole("button", { name: "United Kingdom" }).click();
  note("help now first step", await p.locator("#now-h").innerText({ timeout: 15_000 }));

  // Asking a trusted person (alerts are how they're told; without push the link still works).
  const q = await b.newContext({ baseURL: base, viewport: { width: 375, height: 812 } });
  const a = await q.newPage();
  await p.goto("/people");
  await p.getByRole("button", { name: /Add someone/ }).first().click();
  await p.getByLabel("What do you call them? (for example Anna)").fill("Test A");
  await p.getByLabel("What do they call you? (for example Mum)").fill("Test");
  await p.getByRole("button", { name: "Make the link" }).click();
  const sr = await p.locator(".sr-only", { hasText: "Link:" }).textContent();
  await a.goto(new URL(sr.replace(/^.*Link:\s*/, "").trim()).pathname);
  await a.getByRole("button", { name: /^Accept/ }).click();
  await a.getByText("One more step").waitFor();
  const code = ((await a.getByRole("status").locator("p[aria-label]").textContent()) ?? "").replace(/\D/g, "");
  await p.goto("/people");
  await p.getByLabel("The code Test A reads to you").fill(code);
  await p.getByRole("button", { name: "Confirm Test A" }).click();
  await p.getByRole("button", { name: "Ask Test A: are you contacting me right now?" }).click();
  await p.waitForURL(/\/asks\//);
  const askPage = await p.locator("main").innerText();
  note("ask page", askPage.match(/(alert didn't go through[^\n]*|couldn't alert[^\n]*|sent an alert[^\n]*|Waiting[^\n]*)/i)?.[0] ?? askPage.slice(0, 160).replace(/\n/g, " | "));
  await a.goto(new URL(p.url()).pathname);
  await a.getByRole("button", { name: "Yes, it's me" }).click();
  await a.getByText(/Sent/).first().waitFor();
  let seen = false;
  for (let i = 0; i < 5 && !seen; i++) {
    await p.reload();
    seen = await p.getByText("Test A says it's them.").waitFor({ timeout: 4000 }).then(() => true, () => false);
  }
  note("answer reaches holder", seen);
  await p.goto("/people");
  const alerts = p.locator("section", { has: p.getByRole("heading", { name: "Alerts on this phone" }) });
  note("alerts box", (await alerts.innerText().catch(() => "(none)")).replace(/\n+/g, " | ").slice(0, 200));
  for (const page of [p, a]) {
    await page.goto("/account");
    await page.getByRole("button", { name: "Delete my account" }).click();
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    await page.getByRole("button", { name: "Delete everything now" }).click();
    await page.waitForURL(/deleted=1/);
  }
  note("test accounts", "deleted");
} catch (e) {
  note("FAILED", e.message.split("\n")[0]);
  await p.screenshot({ path: `screenshots/degraded-${off}-fail.png`, fullPage: true });
  process.exitCode = 1;
}
console.log(`== ${off} off\n` + out.join("\n"));
await b.close();
