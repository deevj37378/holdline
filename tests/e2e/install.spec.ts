import { test, expect } from "@playwright/test";

test("put HoldLine on your phone: official steps for each phone", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Put HoldLine on your phone →" }).click();
  await expect(page.getByRole("heading", { name: "Put HoldLine on your phone" })).toBeVisible();
  await page.getByRole("button", { name: "iPhone", exact: true }).click();
  await expect(page.getByText("Scroll down and tap Add to Home Screen.", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: /Apple Support: Bookmark a website/ })).toBeVisible();
  await page.getByRole("button", { name: "Android", exact: true }).click();
  await expect(page.getByText("Tap Install and create shortcut", { exact: false })).toBeVisible();
  await page.screenshot({ path: `screenshots/install-${info.project.name}.png`, fullPage: true });
});

test("paste what I copied fills the box; the iPhone copying guide is sourced", async ({ page, context }, info) => {
  test.skip(info.project.name !== "desktop", "clipboard permission is granted in the desktop project only");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.evaluate(() => navigator.clipboard.writeText("Made-up test text to paste"));
  await page.getByRole("button", { name: "Paste what I copied" }).click();
  await expect(page.getByRole("textbox", { name: "What do you want to check?" })).toHaveValue("Made-up test text to paste");
  await page.getByText("How do I copy a message on iPhone?").click();
  await expect(page.getByText("iPhones can't share messages straight to a website", { exact: false })).toBeVisible();
});

test("an email file is read on the phone into the box, then checked", async ({ page }) => {
  await page.goto("/");
  const eml = "From: Made-up Sender <a@paypa1.com>\nSubject: Account limited\nContent-Type: text/plain\n\nPlease reply with the code we sent to confirm it's you.";
  await page.locator('input[accept=".eml,message/rfc822"]').setInputFiles({ name: "test.eml", mimeType: "message/rfc822", buffer: Buffer.from(eml) });
  await expect(page.getByRole("textbox", { name: "What do you want to check?" })).toHaveValue(/^From: Made-up Sender <a@paypa1\.com>\nSubject: Account limited\nPlease reply with the code/);
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.locator("#result-h")).toHaveText(/Stop/);
});

test("on a computer, /install shows a QR code for the page, drawn on the page (no outside service)", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "the QR code is for computers");
  const outside: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(new URL(page.url() || "http://localhost").origin) && !r.url().startsWith("data:")) outside.push(r.url());
  });
  await page.goto("/install");
  const qr = page.getByRole("img", { name: /^QR code for http:\/\/localhost:\d+\/install$/ });
  await expect(qr).toBeVisible();
  expect(await qr.evaluate((el) => el.tagName.toLowerCase())).toBe("svg");
  expect(outside.filter((u) => !u.includes("localhost"))).toEqual([]);
  await page.screenshot({ path: "screenshots/install-qr-desktop.png", fullPage: true });
});
