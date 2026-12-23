import { test, expect } from "@playwright/test";

const meta = (html: string, prop: string) => html.match(new RegExp(`<meta[^>]+(?:property|name)="${prop}"[^>]+content="([^"]*)"`))?.[1] ?? null;

test("link previews: the home page shows the real product; personal links show only the name", async ({ request }) => {
  const home = await (await request.get("/")).text();
  expect(meta(home, "og:title")).toMatch(/HoldLine/);
  expect(meta(home, "og:description")).toBeTruthy();
  const img = meta(home, "og:image");
  expect(img).toMatch(/opengraph-image/);
  expect((await request.get(new URL(img!).pathname)).status()).toBe(200);

  for (const path of ["/s/abcdefghijklmnopqrstuvwxyz012345", "/asks/00000000-0000-4000-8000-000000000000", "/join/abcdefghijklmnopqrstuvwxyz012345"]) {
    const html = await (await request.get(path)).text();
    expect(meta(html, "og:title"), path).toBe("HoldLine");
    const pimg = meta(html, "og:image");
    expect(pimg, path).toBeTruthy();
    expect(new URL(pimg!).pathname, path).not.toBe(new URL(img!).pathname);
    const r = await request.get(new URL(pimg!).pathname);
    expect(r.status(), path).toBe(200);
    expect(r.headers()["content-type"]).toMatch(/image\/png/);
  }
});

test("a mistyped address gets a friendly page with a way on", async ({ page }) => {
  const r = await page.goto("/no-such-page");
  expect(r?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "We can't find that page" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Check a message" })).toBeVisible();
});

test("how it works: four steps and what it can't do", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("link", { name: "How HoldLine works →" }).click();
  await expect(page.getByRole("heading", { name: "How HoldLine works" })).toBeVisible();
  await expect(page.locator("main ol > li")).toHaveCount(4);
  await expect(page.getByRole("heading", { name: "What HoldLine can't do" })).toBeVisible();
  await page.screenshot({ path: `screenshots/how-it-works-${info.project.name}.png`, fullPage: true });
});
