import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

// A signed-out visitor sees nothing on any page, action or route added in stages 2–6.
test("a signed-out visitor sees nothing", async ({ page, request }) => {
  const id = randomUUID();
  await page.goto("/account");
  await expect(page.getByText("You're not signed in on this device.")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/Your checks|Who can see what|Delete my account/);
  // Email forwarding is hidden when Resend isn't set up (it isn't in tests).
  expect((await request.get("/email")).status()).toBe(404);
  expect((await request.post("/api/email/inbound", { data: {} })).status()).toBe(404);

  expect((await request.get("/account/download")).status()).toBe(404);

  const api = await request.get(`/api/asks/${id}`);
  expect(api.status()).toBeGreaterThanOrEqual(400);
  expect(await api.text()).not.toMatch(/answer|holder|kind/i);

  await page.goto(`/asks/${id}`);
  await expect(page.locator("main")).not.toContainText(/would like you to look|payment|message/i);

  for (const path of ["/api/jobs/queue", "/api/jobs/purge"]) {
    expect((await request.post(path, { data: { type: "advance", id } })).status()).toBe(404);
    expect((await request.get(path)).status()).toBe(404);
  }

  // Share inbox and Protect show only what's on this device; nothing from any account.
  await page.goto("/share");
  await expect(page.locator("main")).not.toContainText(/your people/i);
  await page.goto("/people");
  await expect(page).toHaveURL(/\/start|\/people/);
  await expect(page.locator("main")).not.toContainText(/stop alert|check-up:/i);
});
