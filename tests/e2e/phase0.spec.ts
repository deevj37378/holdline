import { test, expect } from "@playwright/test";

const shot = (name: string, project: string) => `screenshots/${name}-${project}.png`;

test("home shows the promise, start button and emergency link", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("won't believe it");
  await expect(page.getByRole("link", { name: "Start with what's happening" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Money is moving right now" })).toBeVisible();
  await page.screenshot({ path: shot("home", info.project.name), fullPage: true });
});

test("emergency mode gives ordered UK steps with 159 and a copyable script", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Money is moving right now" }).click();
  await expect(page).toHaveURL(/\/emergency/);
  await page.getByLabel("United Kingdom").check();
  await page.getByLabel("Bank transfer").check();
  await page.getByLabel("In the last 24 hours").check();
  await page.getByRole("group", { name: /remote access/ }).getByLabel("Yes", { exact: true }).check();
  const steps = page.getByRole("region", { name: "What to do now" }).locator("ol > li");
  await expect(steps).toHaveCount(5);
  await expect(steps.nth(0)).toContainText("Contact the bank now");
  await expect(steps.nth(0)).toContainText("159");
  await expect(steps.nth(1)).toContainText("Stop the remote access");
  await expect(page.getByRole("button", { name: "Copy the script" })).toBeVisible();
  await expect(page.getByText("999").first()).toBeVisible();
  await page.screenshot({ path: shot("emergency-uk", info.project.name), fullPage: true });
});

test("emergency mode for the US lists the elder fraud hotline", async ({ page }) => {
  await page.goto("/emergency");
  await page.getByLabel("United States").check();
  await page.getByLabel("Gift cards").check();
  await page.getByLabel("It hasn't happened yet").check();
  await page.getByRole("group", { name: /remote access/ }).getByLabel("No", { exact: true }).check();
  await expect(page.getByText("Pause the next payment")).toBeVisible();
  await expect(page.getByText("1-833-372-8311")).toBeVisible();
});

test("guest access then upgrade to an account keeps the session", async ({ page }, info) => {
  await page.goto("/start");
  await page.getByRole("button", { name: "Continue without an account" }).click();
  await expect(page).toHaveURL(/\/cases\/new/);
  await page.goto("/cases");
  await expect(page.getByText("No cases yet.")).toBeVisible();
  await page.getByRole("link", { name: /Guest/ }).click();
  const email = `e2e-${Date.now()}-${info.project.name}@example.com`;
  await page.getByLabel("Your first name").fill("Anna");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct-horse-battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/cases/);
  await expect(page.getByRole("link", { name: "Account" })).toBeVisible();
  await page.screenshot({ path: shot("cases-empty", info.project.name), fullPage: true });
});
