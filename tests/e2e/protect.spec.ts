import { test, expect } from "@playwright/test";

test("protect me: three questions, one job at a time, '1 of N done', kept on the phone; the password check sits inside its own job", async ({ page }, info) => {
  await page.goto("/protect");
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await page.getByRole("button", { name: "iPhone", exact: true }).click();
  await page.getByRole("button", { name: "Gmail (Google)" }).click();
  // Their screen was controlled, so removing those apps comes first.
  await expect(page.locator("#job-now-h")).toHaveText("Remove apps that let someone else see or control your screen");
  await expect(page.getByText(/Touch and hold the app/).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Apple Support: Delete apps on your iPhone or iPad" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Done", exact: true }).first().click();
  await expect(page.locator("#job-now-h")).toHaveText("Turn on two-step sign-in for your main email");
  await page.getByRole("button", { name: "Not for me" }).click();
  await expect(page.getByText(/^1 of \d+ done$/)).toBeVisible();
  await page.screenshot({ path: `screenshots/protect-job-${info.project.name}.png`, fullPage: true });
  await page.reload();
  await expect(page.getByText(/^1 of \d+ done$/)).toBeVisible();
  await expect(page.locator("#job-now-h")).toHaveText("Turn on two-step sign-in for your bank");
  await page.getByRole("button", { name: "Not for me" }).click();
  await page.getByRole("button", { name: "Not for me" }).click();
  await expect(page.locator("#job-now-h")).toHaveText("Check whether a password has leaked");

  await page.route("https://api.pwnedpasswords.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/plain", body: "C6008F9CAB4083784CBD1874F76618D2A97:2254650", headers: { "access-control-allow-origin": "*" } }),
  );
  await page.getByLabel("Type a password you use").fill("password123");
  await page.getByRole("button", { name: "Check this password" }).click();
  await expect(page.getByText("This password has leaked.")).toBeVisible();
  // Only one password box on the page: the list doesn't repeat the current job.
  await expect(page.getByLabel("Type a password you use")).toHaveCount(1);
});
