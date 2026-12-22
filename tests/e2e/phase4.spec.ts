import { test, expect } from "@playwright/test";

const shot = (name: string, project: string) => `screenshots/${name}-${project}.png`;

test("judge path: sample case with no sign-up, rehearsal in two clicks", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See a sample case" }).click(); // click 1
  await expect(page).toHaveURL(/\/cases\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Sample case", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Margaret and the 'safe account'" })).toBeVisible();
  // Code-computed checks and the story change are there
  await expect(page.locator("#claims").getByText("Doesn't match", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "These accounts differ" })).toBeVisible();
  await expect(page.getByText("Tell the bank before the next payment goes")).toBeVisible();
  await page.screenshot({ path: shot("sample-case", info.project.name), fullPage: true });
  await page.getByRole("link", { name: /Try the main feature: practise talking to Margaret/ }).click(); // click 2
  await expect(page.getByRole("button", { name: "Start practising" })).toBeVisible();
});

test("each visitor gets their own copy of the sample", async ({ page, browser }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See a sample case" }).click();
  await expect(page).toHaveURL(/\/cases\/[0-9a-f-]{36}$/);
  const mine = page.url();
  const ctx = await browser.newContext();
  const other = await ctx.newPage();
  await other.goto("/");
  await other.getByRole("button", { name: "See a sample case" }).click();
  await expect(other).toHaveURL(/\/cases\/[0-9a-f-]{36}$/);
  expect(other.url()).not.toBe(mine);
  await other.goto(mine);
  await expect(other.getByText("Margaret and the 'safe account'")).toHaveCount(0);
  await ctx.close();
});

test("recovery file is built from the case and printable", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See a sample case" }).click();
  await expect(page).toHaveURL(/\/cases\/[0-9a-f-]{36}$/);
  await page.getByRole("link", { name: "Recovery file" }).click();
  await expect(page.getByRole("heading", { name: "Recovery file: Margaret" })).toBeVisible();
  await expect(page.getByText("claiming to be from Northbank")).toBeVisible();
  await expect(page.getByText("northbank-secure[.]example").first()).toBeVisible();
  await expect(page.getByText("Report Fraud (England, Wales and Northern Ireland)")).toBeVisible();
  await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
  await page.screenshot({ path: shot("recovery", info.project.name), fullPage: true });
});

test("recovery file doesn't scroll sideways on a phone", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See a sample case" }).click();
  await expect(page).toHaveURL(/\/cases\/[0-9a-f-]{36}$/);
  await page.getByRole("link", { name: "Recovery file" }).click();
  await expect(page.getByRole("heading", { name: "Recovery file: Margaret" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("evidence page shows results and failures from committed files", async ({ page }, info) => {
  await page.goto("/evidence");
  await expect(page.getByRole("heading", { name: "How well does it work?" })).toBeVisible();
  await expect(page.getByText("doesn't show that HoldLine prevents anyone losing money")).toBeVisible();
  await expect(page.getByText("What the first run found, and what changed")).toBeVisible();
  await expect(page.getByText(/Not run yet\./).first()).toBeVisible();
  await expect(page.getByText(/Held-out set/)).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: shot("evidence", info.project.name), fullPage: true });
});
