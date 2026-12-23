import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/** Automated WCAG 2.2 AA checks (axe) on every main screen. They catch a part of accessibility, not all of it. */
async function axe(page: Page, label: string) {
  if (process.env.AXE_DEBUG) console.log("axe:", label, page.url());
  const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
  const r = await new AxeBuilder({ page }).withTags(tags).disableRules(["target-size"]).exclude("nextjs-portal").analyze();
  // Target size, measured with the bottom bar in its own place: axe counts anything it covers at this
  // scroll position as too small, though scrolling (and keyboard focus) brings it clear of the bar.
  await page.addStyleTag({ content: ".bottom-nav{position:static!important}" });
  const t = await new AxeBuilder({ page }).withRules(["target-size"]).exclude("nextjs-portal").analyze();
  await page.evaluate(() => document.querySelectorAll("style").forEach((s) => s.textContent?.includes(".bottom-nav{position:static") && s.remove()));
  r.violations.push(...t.violations);
  const v = r.violations.map((x) => `${label}: ${x.id} (${x.impact}) ${x.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(v, v.join("\n")).toEqual([]);
}

test("axe finds no WCAG 2.2 AA problems on the main screens", async ({ page }) => {
  test.setTimeout(180_000);
  // Colours are measured after they settle, not halfway through a 120ms fade.
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of ["/", "/pay", "/emergency", "/protect", "/people", "/privacy", "/how-it-works", "/install", "/evidence", "/start", "/share", "/sign-in", "/no-such-page"]) {
    await page.goto(path);
    await page.locator("main").first().waitFor();
    await axe(page, path);
  }
  // A result, the call questions, Help now's steps, Protect's questions, and the account page.
  await page.goto("/");
  await page.getByRole("textbox", { name: "What do you want to check?" }).fill("Please download AnyDesk so our technician can fix your computer. Don't tell your bank.");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.locator("#result-h")).toBeVisible();
  await axe(page, "result");
  await page.goto("/");
  await page.getByRole("button", { name: "Someone called me" }).click();
  await axe(page, "call");
  await page.goto("/emergency");
  await page.getByLabel("I paid, or sent money").check();
  await page.getByRole("button", { name: "Show me what to do" }).click();
  await page.getByRole("button", { name: "Bank transfer", exact: true }).click();
  await page.getByRole("button", { name: "United Kingdom" }).click();
  await axe(page, "help steps");
  await page.goto("/protect");
  await axe(page, "protect questions");
  await page.goto("/start");
  await page.getByRole("button", { name: "Continue without an account" }).click();
  await page.waitForURL(/\/cases\/new/);
  await page.goto("/account");
  await page.getByRole("heading", { name: "Your account" }).waitFor();
  await axe(page, "account");
});

test("keyboard only: skip link, then Check is reachable and works without a mouse", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "keyboard on desktop");
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("textbox", { name: "What do you want to check?" })).toBeFocused();
  await page.keyboard.type("Your parcel is held. Pay the 1.99 fee at parcel-redeliver.example now");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Check", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#result-h")).toBeFocused();
});

test("reduced motion: nothing animates", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("/");
  const long = await page.evaluate(() =>
    [...document.querySelectorAll("*")].filter((e) => {
      const s = getComputedStyle(e);
      return parseFloat(s.transitionDuration) > 0.01 || (s.animationName !== "none" && parseFloat(s.animationDuration) > 0.01);
    }).length,
  );
  expect(long).toBe(0);
  await ctx.close();
});

test("keyboard focus is never hidden under the bottom bar", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "phone");
  await page.goto("/");
  await page.getByRole("link", { name: "I'm about to pay someone" }).focus();
  const clear = await page.evaluate(() => {
    const a = document.activeElement!.getBoundingClientRect();
    const nav = document.querySelector(".bottom-nav")!.getBoundingClientRect();
    return a.bottom <= nav.top + 1;
  });
  expect(clear).toBe(true);
});

test("screens for the older person: body text at least 22px, buttons at least 56px", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "phone");
  for (const path of ["/", "/pay", "/emergency", "/protect", "/people", "/start", "/how-it-works", "/privacy"]) {
    await page.goto(path);
    const r = await page.evaluate(() => {
      const main = document.querySelector("main")!;
      const p = main.querySelector("p, li, label");
      const btns = [...main.querySelectorAll<HTMLElement>("button.btn, a.btn, label.btn")].filter((b) => b.offsetParent);
      return { text: parseFloat(getComputedStyle(p ?? main).fontSize), small: btns.filter((b) => b.getBoundingClientRect().height < 55.5).map((b) => b.textContent?.trim()) };
    });
    expect(r.text, path).toBeGreaterThanOrEqual(22);
    expect(r.small, path).toEqual([]);
  }
});
