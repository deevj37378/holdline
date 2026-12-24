import { test, expect } from "@playwright/test";

const shot = (name: string, project: string) => `screenshots/${name}-${project}.png`;

test("a look-alike link and a request for a code give Stop, with quotes, and nothing is clickable", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "What do you want to check?" }).fill(
    "PayPal: your account is limited. Log in at https://paypal-secure-help.top/login within 24 hours. We have sent you a code, please reply with the code to confirm it's you.",
  );
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Stop. Don't click, pay or reply." })).toBeVisible();
  await expect(page.getByText("This link uses the name PayPal, but it isn't their main address")).toBeVisible();
  await expect(page.getByText(/paypal-secure-help\[\.\]top/).first()).toBeVisible();
  await expect(page.locator("a[href*='paypal-secure-help']")).toHaveCount(0);
  await expect(page.getByText("Santander UK:")).toBeVisible();
  await page.getByText("What we checked and couldn't check").click();
  await expect(page.getByText("Google's list of dangerous websites")).toBeVisible();
  // Report it: the country is asked once and remembered on this device.
  await expect(page.getByRole("heading", { name: "Report it" })).toBeVisible();
  await page.getByRole("button", { name: "United Kingdom" }).click();
  await expect(page.getByText("Report Fraud (England, Wales and Northern Ireland)")).toBeVisible();
  await expect(page.getByText(/Source: .*checked 20/).first()).toBeVisible();
  await page.screenshot({ path: shot("check-stop", info.project.name), fullPage: true });
  await page.getByRole("button", { name: "Check something else" }).click();
  await expect(page.getByRole("textbox", { name: "What do you want to check?" })).toHaveValue("");
});

test("a real bank code message isn't Stop, and says what couldn't be checked", async ({ page }, info) => {
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "What do you want to check?" })
    .fill("Your Barclays code is 482913. Never share this code with anyone, even if they say they're from Barclays. We will never call you to ask for it.");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  const h = page.locator("#result-h");
  await expect(h).toBeVisible();
  await expect(h).not.toHaveText(/Stop/);
  // No AI is connected in tests, and code found nothing: it says it couldn't finish. Never "no warning signs",
  // never a warning without a reason, and it offers to try again.
  await expect(h).toHaveText("We couldn't finish this check.");
  await expect(page.getByText("No warning signs", { exact: false })).toHaveCount(0);
  await expect(page.getByText("Some of our checks didn't run. The ones that did found nothing", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByText("Not sure? Ask someone you trust").first()).toBeVisible();
  await expect(page.getByText(/Not checked: We didn't check this today/).first()).toBeVisible();
  await page.screenshot({ path: shot("check-partial", info.project.name), fullPage: true });
});

test("an empty check explains what to do", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Paste a message" })).toHaveText("Paste a message or link, or add a screenshot, then press Check.");
});

test("someone called me: five questions, one per screen, then a result", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Someone called me" }).click();
  await expect(page.getByText("Question 1 of 5")).toBeVisible();
  await page.getByRole("button", { name: "My bank" }).click();
  await page.getByLabel("A code sent to my phone, a PIN or a password").check();
  await page.getByLabel("To move my money somewhere to keep it safe").check();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await page.getByRole("button", { name: "No", exact: true }).click();
  await page.getByRole("button", { name: "They called me" }).click();
  await expect(page.getByRole("heading", { name: "Stop. Don't click, pay or reply." })).toBeVisible();
  await expect(page.getByText("It asks you to move your money to keep it safe. Banks and police never ask this.")).toBeVisible();
  await page.screenshot({ path: shot("check-call", info.project.name), fullPage: true });
});

test("a screenshot without the image AI says it couldn't be read", async ({ page }) => {
  await page.goto("/");
  // A 1×1 PNG.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.locator("input[type=file][accept^=image]").setInputFiles({ name: "shot.png", mimeType: "image/png", buffer: png });
  await expect(page.getByText("1 picture added.")).toBeVisible();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.locator("#result-h")).toHaveText("We couldn't finish this check.");
  await expect(page.getByText("We couldn't read your picture. Please type or paste the words from it, then check again.")).toBeVisible();
});

test("evidence page leads with the least flattering numbers, says who wrote each set, and shows the first run", async ({ page }, info) => {
  await page.goto("/evidence");
  const h2s = await page.locator("main h2").allInnerTexts();
  expect(h2s[0]).toBe("The least flattering numbers first");
  await expect(page.getByText(/Without the AI, code couldn't decide on \d+ of \d+ scams/)).toBeVisible();
  await expect(page.getByText(/10-second limit for \d+ of \d+ messages/)).toBeVisible();
  await expect(page.getByRole("cell", { name: "Not supplied yet, so not run" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "1. The harmful mistakes" })).toBeVisible();
  await expect(page.getByText("First, untuned run:").first()).toBeVisible();
  await expect(page.getByText("This doesn't show that HoldLine prevents losses.")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: shot("evidence", info.project.name), fullPage: true });
});

test("the Check button is on the first screen of a phone", async ({ page }, info) => {
  test.skip(info.project.name !== "phone");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const box = await page.getByRole("button", { name: "Check", exact: true }).boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y + box!.height).toBeLessThanOrEqual(812);
  await expect(page.getByRole("link", { name: "Help now" }).first()).toBeVisible();
  await page.screenshot({ path: `screenshots/home-first-screen-phone.png` });
});
