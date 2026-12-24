// Section 6 journeys 1, 2, 7, 8 and 9 on the live site, at 375×812 and 1280×900. One person, made-up content, no sign-up.
// Run: node tests/live/journeys-one.mjs
import { chromium } from "@playwright/test";

const BASE = process.env.BASE ?? "https://holdline-pi.vercel.app";
const browser = await chromium.launch();
const results = [];
const record = (n, size, ok, note) => {
  results.push({ journey: n, size, ok, note });
  console.log(`JOURNEY ${n} @${size}: ${ok ? "PASS" : "FAIL"} — ${note}`);
};
const sizes = [
  ["375", { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }],
  ["1280", { viewport: { width: 1280, height: 900 } }],
];
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

// A picture of a made-up scam text, drawn in the browser, for the screenshot check.
async function scamPicture() {
  const p = await browser.newPage({ viewport: { width: 390, height: 300 } });
  await p.setContent(`<body style="font:20px sans-serif;padding:20px;background:#fff"><div style="background:#e9e9eb;border-radius:18px;padding:14px">
    Test Post: your parcel is on hold. Pay the £1.99 redelivery fee today or it will be returned: testpost-redelivery-fee.com/pay</div></body>`);
  const buf = await p.screenshot();
  await p.close();
  return buf;
}
const picture = await scamPicture();

for (const [size, opts] of sizes) {
  const ctx = await browser.newContext({ ...opts, baseURL: BASE });
  const page = await ctx.newPage();
  const shot = (n) => page.screenshot({ path: `screenshots/live-journey-${n}-${size}.png`, fullPage: true });
  try {
    // ---- 1. A first-time visitor pastes a text and gets a clear result in under 10 seconds, without signing up.
    await page.goto("/");
    await page.getByRole("textbox").first().fill("Hi Mum, I've broken my phone, this is my new number. Can you send £450 for a new one today? Don't tell Dad, I'll explain later.");
    const t = Date.now();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await page.locator("#result-h").waitFor({ timeout: 30_000 });
    const s = (Date.now() - t) / 1000;
    const head = (await page.locator("#result-h").innerText()).trim();
    const session = await (await page.request.get("/api/auth/get-session")).json().catch(() => null);
    await shot("1");
    record(1, size, s < 10 && !session && (await wide(page)) <= 0, `"${head}" in ${s.toFixed(1)} s; signed in: ${Boolean(session)}`);

    // ---- 2. A screenshot, a link and a phone call.
    await page.goto("/");
    await page.locator("input[type=file][accept^=image]").setInputFiles({ name: "text.png", mimeType: "image/png", buffer: picture });
    await page.getByText("1 picture added.").waitFor();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await page.locator("#result-h").waitFor({ timeout: 45_000 });
    const pic = (await page.locator("#result-h").innerText()).trim();
    const picQuote = await page.getByText(/redelivery|£1\.99|parcel/i).first().isVisible().catch(() => false);
    await shot("2-picture");
    await page.goto("/");
    await page.getByRole("textbox").first().fill("https://paypa1-account-verify.com/login");
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await page.locator("#result-h").waitFor({ timeout: 30_000 });
    const link = (await page.locator("#result-h").innerText()).trim();
    const lookalike = await page.getByText(/looks like it's from PayPal/).first().isVisible().catch(() => false);
    await shot("2-link");
    await page.goto("/");
    await page.getByRole("button", { name: "Someone called me" }).click();
    await page.getByRole("button", { name: "My bank" }).click();
    await page.getByLabel("A code sent to my phone, a PIN or a password").check();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: "Yes", exact: true }).click();
    await page.getByRole("button", { name: "No", exact: true }).click();
    await page.getByRole("button", { name: "They called me" }).click();
    await page.locator("#result-h").waitFor();
    const call = (await page.locator("#result-h").innerText()).trim();
    await shot("2-call");
    record(2, size, /Stop|Check first/.test(pic) && /Stop/.test(link) && lookalike && /Stop/.test(call), `picture → "${pic}" (words from it shown: ${picQuote}); link → "${link}" (look-alike of PayPal named: ${lookalike}); call → "${call}"`);

    // ---- 7. Paying their regular builder isn't frightened off.
    await page.goto("/pay");
    const options = ["A company, shop, landlord or tradesperson", "A bank transfer", "A bill, an invoice or work done", "Nobody. It was my own idea", "No website"];
    // Yes/no questions, answered as for a builder they've used for years.
    const yesNo = [
      [/on the phone or messaging you right now/, "No"],
      [/details changed recently/, "No"],
      [/met them in person/, "Yes"],
      [/give you the account details/, "Yes"],
      [/keep it secret/, "No"],
      [/something bad would happen/, "No"],
      [/get in touch with you first/, "No"],
    ];
    const shown = () => page.locator("#result-h").waitFor({ timeout: 800 }).then(() => true, () => false);
    for (let i = 0; i < 16 && !(await shown()); i++) {
      let done = false;
      for (const a of options) {
        const b = page.getByRole("button", { name: a, exact: true }).first();
        if (await b.isVisible().catch(() => false)) {
          await b.click();
          done = true;
          break;
        }
      }
      if (!done && (await page.getByText("How much is it?", { exact: true }).isVisible().catch(() => false))) {
        await page.locator("main input").first().fill("£2,400");
        await page.getByRole("button", { name: "Next", exact: true }).click();
        done = true;
      }
      if (!done) {
        const q = await page.locator("main").innerText();
        const hit = yesNo.find(([re]) => re.test(q));
        await page.getByRole("button", { name: hit ? hit[1] : "No", exact: true }).first().click();
      }
      await page.waitForTimeout(400);
    }
    const pay = (await page.locator("#result-h").innerText()).trim();
    const words = await page.locator("main").innerText();
    await shot("7");
    record(7, size, !/^Stop/.test(pay) && !/scam/i.test(pay), `"${pay}"; page mentions "scam" ${(words.match(/scam/gi) ?? []).length} times`);

    // ---- 8. Gave away a password and let a stranger into the computer: right steps, right order, in flight mode.
    await page.goto("/emergency");
    await page.getByText("This page now works on this phone even without the internet.").waitFor();
    await page.waitForTimeout(3000);
    await ctx.setOffline(true);
    await page.goto("/emergency");
    await page.getByLabel("I gave a password").check();
    await page.getByLabel("I let someone into my computer or phone").check();
    await page.getByRole("button", { name: "Show me what to do" }).click();
    await page.getByRole("button", { name: "United Kingdom" }).click();
    await page.locator("#now-h").waitFor();
    const steps = [];
    for (let i = 0; i < 20; i++) {
      const h = await page.locator("#now-h").innerText();
      steps.push(h);
      if (h.startsWith("You've been through")) break;
      await page.getByRole("button", { name: "Done", exact: true }).click();
      await page.waitForFunction((prev) => document.querySelector("#now-h")?.textContent !== prev, h);
    }
    await shot("8");
    await ctx.setOffline(false);
    // The stranger's way in is closed before passwords are changed (from a different device).
    const device = steps.findIndex((s) => /Remove the app|device you used|internet/i.test(s));
    const pw = steps.findIndex((s) => /password/i.test(s));
    record(8, size, device >= 0 && pw > device && steps.at(-1).startsWith("You've been through"), `offline; steps: ${steps.join(" → ")}`);

    // ---- 9. Two Protect jobs done, back the next day, still saved.
    await page.goto("/protect");
    await page.getByRole("button", { name: "Yes", exact: true }).click();
    await page.getByRole("button", { name: "iPhone", exact: true }).click();
    await page.getByRole("button", { name: "Gmail (Google)" }).click();
    const first = await page.locator("#job-now-h").innerText();
    await page.getByRole("button", { name: "Done", exact: true }).first().click();
    await page.locator("#job-now-h").filter({ hasNotText: first }).waitFor();
    await page.getByRole("button", { name: "Done", exact: true }).first().click();
    await page.getByText(/^2 of \d+ done$/).waitFor();
    const state = await ctx.storageState();
    await ctx.close();
    const next = await browser.newContext({ ...opts, baseURL: BASE, storageState: state });
    const p2 = await next.newPage();
    await p2.clock.setFixedTime(new Date(Date.now() + 24 * 3600_000));
    await p2.goto("/protect");
    const kept = await p2.getByText(/^2 of \d+ done$/).isVisible({ timeout: 10_000 }).catch(() => false);
    await p2.screenshot({ path: `screenshots/live-journey-9-${size}.png`, fullPage: true });
    record(9, size, kept, `"${first}" and the next job done; a day later in a new browser session with the same phone storage: ${kept ? "2 done, saved" : "not found"}`);
    await next.close();
  } catch (e) {
    console.log(`FAILED @${size}:`, e.message.split("\n")[0]);
    await shot("fail").catch(() => {});
    process.exitCode = 1;
  }
}
console.log(JSON.stringify(results));
await browser.close();
