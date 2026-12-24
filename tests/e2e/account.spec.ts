import { test, expect } from "@playwright/test";

test("your account: history, who sees what, devices, download, and delete after typing DELETE", async ({ page }, info) => {
  await page.goto("/start");
  await page.getByRole("button", { name: "Continue without an account" }).click();
  await expect(page).toHaveURL(/\/cases\/new/);
  // A payment check is recorded in history (date, kind, result only).
  await page.goto("/pay");
  const tap = (n: string) => page.getByRole("button", { name: n, exact: true }).click();
  await tap("My bank, the police or a government office");
  await tap("I'm not sure");
  await tap("A bank transfer");
  await tap("To keep my money safe");
  await tap("Someone who said they were from my bank, the police or the government");
  await tap("No website");
  for (const a of ["No", "No", "No", "No", "No"]) {
    await expect(page.locator("legend")).toBeVisible();
    await tap(a);
  }
  await expect(page.locator("#result-h")).toBeVisible();

  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Your checks" })).toBeVisible();
  await expect(page.getByText(/A payment: Stop/)).toBeVisible();
  await expect(page.getByText(/Nobody sees your checks/)).toBeVisible();
  await expect(page.getByText(/\(this one\)/)).toBeVisible();
  await page.screenshot({ path: `screenshots/account-${info.project.name}.png`, fullPage: true });

  const res = await page.request.get("/account/download");
  expect(res.headers()["content-disposition"]).toMatch(/attachment; filename="holdline-my-data-/);
  const data = await res.json();
  expect(data.checkHistory[0]).toMatchObject({ kind: "payment", result: "stop" });

  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByText("This can't be undone.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete everything now" })).toBeDisabled();
  await page.getByLabel("Type DELETE to confirm").fill("delete");
  await page.getByRole("button", { name: "Delete everything now" }).click();
  await expect(page.getByText("Your account and everything in it has been deleted.")).toBeVisible();
  expect((await page.request.get("/account/download")).status()).toBe(404);
});

test("signed out, /account is its own 'Your account' page, not 'Start a case'", async ({ page }) => {
  await page.goto("/account");
  await expect(page).toHaveURL(/\/account$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your account");
  await expect(page.getByText("You're not signed in on this device.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByText(/Start a case/i)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
