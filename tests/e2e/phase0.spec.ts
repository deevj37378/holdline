import { test, expect } from "@playwright/test";

const shot = (name: string, project: string) => `screenshots/${name}-${project}.png`;

test("home shows the promise and the four-word navigation", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What do you want to check?");
  const nav = page.getByRole("navigation", { name: "Main" });
  for (const w of ["Check", "My people", "Protect", "Help now"]) await expect(nav.getByRole("link", { name: w, exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Check", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("banner").getByRole("link", { name: "Help now" })).toBeVisible();
  await page.screenshot({ path: shot("home", info.project.name), fullPage: true });
  await nav.getByRole("link", { name: "Help now" }).click();
  await expect(page).toHaveURL(/\/emergency/);
});

test("password check sends only 5 characters of the hash, never the password", async ({ page }, info) => {
  const seen: string[] = [];
  // SHA-1("password123") = CBFDAC6008F9CAB4083784CBD1874F76618D2A97
  await page.route("https://api.pwnedpasswords.com/**", async (route) => {
    seen.push(route.request().url() + JSON.stringify(route.request().headers()) + (route.request().postData() ?? ""));
    await route.fulfill({ status: 200, contentType: "text/plain", body: "0000000000000000000000000000000000A:0\r\nC6008F9CAB4083784CBD1874F76618D2A97:2254650", headers: { "access-control-allow-origin": "*" } });
  });
  await page.goto("/protect");
  await page.evaluate(() => localStorage.setItem("holdline.protect", JSON.stringify({ v: 1, answers: { screen: "no", phone: "android", email: "gmail" }, jobs: { email_2sv: "done", bank_2sv: "done", who_signed_in: "done" } })));
  await page.reload();
  await page.getByLabel("Type a password you use").fill("password123");
  await page.getByRole("button", { name: "Check this password" }).click();
  await expect(page.getByText("This password has leaked.")).toBeVisible();
  await expect(page.getByLabel("Type a password you use")).toHaveValue("");
  expect(seen).toHaveLength(1);
  expect(seen[0]).toContain("/range/CBFDA");
  expect(seen[0]).not.toContain("password123");
  expect(seen[0]).not.toContain("C6008F9CAB");
  expect(seen[0].toLowerCase()).toContain("add-padding");
  await page.screenshot({ path: shot("protect-leaked", info.project.name), fullPage: true });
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
  // They stay on Your account, now signed in with the email; the guest's cases came with them.
  await expect(page).toHaveURL(/\/account/);
  await expect(page.getByText(`Signed in as ${email}.`)).toBeVisible();
  await page.goto("/cases");
  await expect(page.getByRole("link", { name: "Account", exact: true })).toBeVisible();
  await page.screenshot({ path: shot("cases-empty", info.project.name), fullPage: true });
});
