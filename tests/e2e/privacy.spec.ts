import { test, expect } from "@playwright/test";

test("privacy page covers the lock screen, the queue, email, the device and sealing", async ({ page }, info) => {
  await page.goto("/privacy");
  for (const h of ["What we store", "What we never store", "How it's protected", "What shows on a lock screen", "Background jobs", "Email", "How long", "Who can see a case"]) {
    await expect(page.getByRole("heading", { name: h, exact: true })).toBeVisible();
  }
  const text = (await page.locator("main").innerText()).replace(/Safe Browsing/g, "");
  expect(text).not.toMatch(/\bsafe\b|elderly|victim|vulnerable/i);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await page.screenshot({ path: `screenshots/privacy-${info.project.name}.png`, fullPage: true });
});
