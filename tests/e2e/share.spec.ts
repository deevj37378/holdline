import { test, expect } from "@playwright/test";

test("sharing from Android is caught on the phone: the server never gets it, and it's deleted after reading", async ({ page }, info) => {
  test.skip(info.project.name !== "phone");
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now the worker controls the page
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  // What the share sheet does: a multipart POST to /share.
  const landed = await page.evaluate(async () => {
    const fd = new FormData();
    fd.set("title", "");
    fd.set("text", "Made-up shared text: your parcel is waiting, pay the fee");
    fd.set("url", "");
    const r = await fetch("/share", { method: "POST", body: fd });
    return r.url;
  });
  // The worker answered: the server would have sent it to ?paste=1.
  expect(landed).toContain("/share?shared=1");
  await page.goto("/share?shared=1");
  await expect(page.getByRole("textbox", { name: "What do you want to check?" })).toHaveValue("Made-up shared text: your parcel is waiting, pay the fee");
  await expect(page.getByText("Nothing has been sent anywhere yet.", { exact: false })).toBeVisible();
  // Read once, then gone from the phone.
  expect(await page.evaluate(() => caches.has("holdline-share"))).toBe(false);
});

test("without the worker, a share isn't read: the person is asked to paste", async ({ request, page }) => {
  const r = await request.post("/share", { multipart: { text: "Made-up text" }, maxRedirects: 0 });
  expect(r.status()).toBe(303);
  expect(r.headers()["location"]).toMatch(/\/share\?paste=1$/);
  await page.goto("/share?paste=1");
  await expect(page.getByText("couldn't receive that share", { exact: false })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "What do you want to check?" })).toHaveValue("");
});
