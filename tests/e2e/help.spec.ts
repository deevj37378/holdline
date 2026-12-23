import { test, expect } from "@playwright/test";

const shot = (name: string, project: string) => `screenshots/${name}-${project}.png`;

test("it already happened: several answers, one step at a time, progress kept on the phone, a record", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("banner").getByRole("link", { name: "Help now" }).click();
  await expect(page).toHaveURL(/\/emergency/);
  await page.getByLabel("I paid, or sent money").check();
  await page.getByLabel("I let someone into my computer or phone").check();
  await page.getByLabel("I gave a password").check();
  await page.getByRole("button", { name: "Show me what to do" }).click();
  await page.getByRole("button", { name: "Bank transfer", exact: true }).click();
  await page.getByRole("button", { name: "United Kingdom" }).click();

  await expect(page.getByText("Step 1 of 8")).toBeVisible();
  await expect(page.locator("#now-h")).toHaveText("If you're still on a call or chat with them, end it");
  await expect(page.getByText("999").first()).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator("#now-h")).toHaveText("Call your bank now");
  await expect(page.locator("section", { has: page.locator("#now-h") }).getByText("159").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy the script" }).first()).toBeVisible();
  await page.screenshot({ path: shot("help-step", info.project.name), fullPage: true });

  // "I can't do this" gives another way and "Tell someone", then moves on.
  await page.getByRole("button", { name: "I can't do this" }).click();
  await expect(page.getByText("Contact your bank using your banking app instead of calling.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Send a text" }).first()).toHaveAttribute("href", /^sms:/);
  await page.getByRole("button", { name: "Skip this step for now" }).click();
  await expect(page.locator("#now-h")).toHaveText("Remove the app they asked you to install");

  // Saved on this device: a reload asks whether it's the same thing, then opens at the same step.
  await page.reload();
  await expect(page.getByRole("heading", { name: /^Your list from / })).toBeVisible();
  await page.getByRole("button", { name: "Carry on with this" }).click();
  await expect(page.locator("#now-h")).toHaveText("Remove the app they asked you to install");
  await expect(page.getByText("2 of 8 steps done")).toBeVisible();

  await page.getByRole("button", { name: "Show my record" }).click();
  await expect(page.getByText(/Call your bank now — couldn't do yet/)).toBeVisible();
  await expect(page.getByText("Watch out for people offering to get your money back")).toBeVisible();
  await page.screenshot({ path: shot("help-record", info.project.name), fullPage: true });

  await page.getByRole("button", { name: /Start again/ }).click();
  await expect(page.getByText("What happened? Choose all that apply.")).toBeVisible();
});
