// Stage 7.3 on the live site, on a phone (375×812): the daughter's whole journey, with the older
// person's consent for ask → case. Three "Test" people, made-up content; both accounts are deleted at the end.
import { chromium } from "@playwright/test";

const BASE = process.env.BASE ?? "https://holdline-pi.vercel.app";
const browser = await chromium.launch();
const ctx = () => browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, baseURL: BASE });
const page = async () => (await ctx()).newPage();
const t0 = Date.now();
const log = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s`, ...a);
const shot = (p, n) => p.screenshot({ path: `screenshots/live-daughter-${n}.png`, fullPage: true });

const mum = await page();
const anna = await page();
try {
  // 1. Mum adds her daughter (Test A), who confirms with the code.
  await mum.goto("/people");
  await mum.getByRole("button", { name: /Add someone/ }).first().click();
  await mum.getByLabel("What do you call them? (for example Anna)").fill("Test A");
  await mum.getByLabel("What do they call you? (for example Mum)").fill("Test");
  await mum.getByRole("button", { name: "Make the link" }).click();
  const sr = await mum.locator(".sr-only", { hasText: "Link:" }).textContent();
  await anna.goto(new URL(sr.replace(/^.*Link:\s*/, "").trim()).pathname);
  await anna.getByRole("button", { name: /^Accept/ }).click();
  await anna.getByText("One more step").waitFor();
  const code = ((await anna.getByRole("status").locator("p[aria-label]").textContent()) ?? "").replace(/\D/g, "");
  await mum.goto("/people");
  await mum.getByLabel("The code Test A reads to you").fill(code);
  await mum.getByRole("button", { name: "Confirm Test A" }).click();
  await mum.getByRole("button", { name: "Ask Test A: are you contacting me right now?" }).waitFor();
  log("connected");

  // 2. Mum checks a made-up message and asks Test A.
  await mum.goto("/");
  await mum.getByRole("textbox").first().fill("Test Bank fraud team: your savings are at risk. Move your savings to a safe account today. Do not tell anyone at the branch.");
  await mum.getByRole("button", { name: "Check", exact: true }).click();
  await mum.locator("#result-h").waitFor({ timeout: 30_000 });
  log("result:", (await mum.locator("#result-h").innerText()).trim());
  await mum.getByRole("button", { name: "Ask Test A" }).click();
  await mum.waitForURL(/\/asks\//);
  const askUrl = new URL(mum.url()).pathname;
  log("asked");

  // 3. Test A asks to keep it; nothing is filled in yet.
  await anna.goto(askUrl);
  await anna.getByRole("heading", { name: /Test would like your help/ }).waitFor();
  await anna.getByRole("button", { name: "Don't do it" }).click();
  await anna.getByRole("button", { name: "Ask Test if I can keep it" }).click();
  await anna.getByText(/We've asked Test/).waitFor();
  await shot(anna, "1-ask-to-keep");
  const before = await (await anna.goto(`/cases/new?ask=${askUrl.split("/").pop()}`), anna.getByLabel("Messages they were sent (optional)").inputValue());
  log("prefilled before consent:", before.length > 0);

  // 4. Mum says yes on her own phone.
  await mum.goto(askUrl);
  await mum.getByRole("heading", { name: "Test A would like to keep what you sent, to help you with it" }).waitFor();
  await shot(mum, "2-consent");
  await mum.getByRole("button", { name: "Yes, they can keep it" }).click();
  await mum.getByText("Thank you. Test A can now keep it.").waitFor();
  log("Mum agreed");

  // 5. Test A starts the case from it.
  await anna.goto(askUrl);
  await anna.getByRole("link", { name: "Start a case from this" }).click();
  await anna.getByText(/What Test sent you is filled in below/).waitFor();
  log("prefilled after consent:", (await anna.getByLabel("Messages they were sent (optional)").inputValue()).includes("safe account"));
  await anna.getByLabel("Your first name").fill("Test A");
  await anna.getByLabel("What's happening?").fill(((await anna.getByLabel("What's happening?").inputValue()) + "\nShe says Test B from the bank told her this on the phone too.").slice(0, 2000));
  await shot(anna, "3-new-case");
  await anna.getByRole("button", { name: /fill it in myself/ }).click();
  await anna.getByRole("heading", { name: "Is this right?" }).waitFor();
  await anna.getByRole("button", { name: "Add a claim" }).click();
  const c1 = anna.getByRole("group", { name: "Claim 1" });
  await c1.getByLabel("Exact words").fill("Move your savings to a safe account today");
  await c1.getByText("Found in the text").waitFor();
  await c1.getByLabel("Who said it").fill("A message saying it's from the bank");
  await c1.getByLabel("In plain words").fill("Asked her to move her savings to a 'safe account'.");
  await c1.getByLabel("Who they say they are").selectOption("bank");
  await c1.getByLabel("What they asked for").selectOption("move_money_to_protect");
  await c1.getByText("More details (optional)").click();
  await c1.getByLabel("A real person who could confirm it (optional)").fill("Test B");
  await anna.getByRole("button", { name: "Save the case" }).click();
  await anna.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
  const caseUrl = new URL(anna.url()).pathname;
  await anna.getByText("What doesn't fit, and why").first().waitFor();
  await shot(anna, "4-case");
  log("case saved; what doesn't fit shown");

  // 6. Ask the named person.
  await anna.getByRole("link", { name: "Send them a question" }).first().click();
  await anna.getByRole("button", { name: "Send Test B a question" }).click();
  await anna.getByRole("button", { name: "Make the link" }).click();
  await anna.getByText("Send this from your phone:").waitFor();
  const qMsg = await anna.locator("p.break-words").first().innerText();
  const qUrl = qMsg.match(/https?:\/\/\S+\/s\/[A-Za-z0-9_-]+/)[0];
  const b = await page();
  await b.goto(new URL(qUrl).pathname);
  await b.getByText("Test A is asking you one question").waitFor();
  await shot(b, "5-question");
  await b.getByRole("button", { name: "No, that's not true" }).click();
  await b.getByText("Test A will see your answer").waitFor();
  log("named person answered");

  // 7. Check it together with Mum.
  await anna.goto(caseUrl);
  await anna.getByRole("button", { name: "Make a link for Test" }).click();
  await anna.getByText("Can we look at this payment together? You decide what to share.").waitFor();
  const tMsg = await anna.locator("p.break-words").first().innerText();
  const tUrl = tMsg.match(/https?:\/\/\S+\/s\/[A-Za-z0-9_-]+/)[0];
  await mum.goto(new URL(tUrl).pathname);
  await mum.getByRole("heading", { name: /Is someone on the phone with you now/ }).waitFor();
  await mum.getByRole("button", { name: "No", exact: true }).click();
  await mum.getByRole("button", { name: "Start", exact: true }).click();
  await mum.getByRole("textbox").fill("A man from the bank said to move it today.");
  await mum.getByRole("button", { name: "Next", exact: true }).click();
  await mum.getByRole("button", { name: "Finish now" }).click();
  await mum.getByRole("button", { name: "Share my answers with Test A" }).click();
  await mum.getByText("It's still your decision").waitFor();
  await shot(mum, "6-together");
  log("checked together");

  // 8. Call card and recovery file.
  await anna.goto(caseUrl);
  await anna.getByText(/^What Test shared through a link/).waitFor();
  await anna.goto(`${caseUrl}/call-card`);
  await anna.getByRole("button", { name: /Print/ }).first().waitFor();
  await shot(anna, "7-call-card");
  await anna.goto(`${caseUrl}/recovery`);
  await anna.getByRole("button", { name: "Print or save as PDF" }).waitFor();
  await shot(anna, "8-recovery");
  const over = await anna.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  log("call card and recovery file shown; sideways scroll:", over);
} catch (e) {
  log("FAILED:", e.message.split("\n")[0]);
  await shot(anna, "fail-anna").catch(() => {});
  await shot(mum, "fail-mum").catch(() => {});
  process.exitCode = 1;
} finally {
  // Delete both Test accounts and everything in them.
  for (const [p, n] of [[anna, "Test A"], [mum, "Test"]]) {
    try {
      await p.goto("/account");
      await p.getByRole("button", { name: "Delete my account" }).click();
      await p.getByLabel("Type DELETE to confirm").fill("DELETE");
      await p.getByRole("button", { name: "Delete everything now" }).click();
      await p.waitForURL(/deleted=1/);
      log("deleted", n);
    } catch (e) {
      log("COULD NOT DELETE", n, e.message.split("\n")[0]);
    }
  }
  await browser.close();
}
