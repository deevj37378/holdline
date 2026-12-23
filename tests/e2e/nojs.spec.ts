import { test, expect } from "@playwright/test";

// On a slow connection someone may press Check before the page's JavaScript has loaded.
// The form must still work, and the message must never end up in the web address.
test.use({ javaScriptEnabled: false });

test("Check works before JavaScript loads, and the text stays out of the address", async ({ page }, info) => {
  const urls: string[] = [];
  page.on("request", (r) => urls.push(r.url()));
  await page.goto("/");
  const msg = "Your bank fraud team: move your savings to a safe account today. Do not tell anyone.";
  await page.getByRole("textbox", { name: "What do you want to check?" }).fill(msg);
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.locator("#result-h")).toContainText("Stop");
  expect(page.url()).not.toMatch(/savings|text=/);
  for (const u of urls) expect(u).not.toMatch(/savings|safe%20account|safe\+account/);
  await page.screenshot({ path: `screenshots/nojs-result-${info.project.name}.png`, fullPage: true });
});

test("other plain POSTs to pages are still refused", async ({ request }) => {
  expect((await request.post("/pay", { multipart: { text: "x" } })).status()).toBe(404);
  expect((await request.post("/", { form: { text: "x" } })).status()).toBe(404);
});

test("no form can put what someone typed into the address before the page loads", async ({ page }) => {
  for (const path of ["/", "/pay", "/protect", "/people", "/sign-in", "/start"]) {
    await page.goto(path);
    const bad = await page.evaluate(() =>
      [...document.querySelectorAll("form")].filter((f) => (f.getAttribute("method") ?? "get").toLowerCase() === "get" && !f.getAttribute("action")?.startsWith("javascript:")).length,
    );
    expect(bad, path).toBe(0);
  }
});
