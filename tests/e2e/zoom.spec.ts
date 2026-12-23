import { test, expect, type Page } from "@playwright/test";

/** WCAG 2.2 AA reflow: at 200% text on a 375px screen nothing needs sideways scrolling, and the bottom bar hides nothing. */
test.use({ viewport: { width: 375, height: 812 } });

async function zoom(page: Page) {
  await page.addStyleTag({ content: "html { font-size: 225% !important; }" });
}
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("200% text: home, a result, protect, help now and evidence reflow without sideways scrolling", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "phone only");
  for (const path of ["/", "/protect", "/emergency", "/evidence", "/people"]) {
    await page.goto(path);
    await zoom(page);
    expect(await overflow(page), path).toBeLessThanOrEqual(0);
  }
  await page.goto("/");
  await page.getByRole("textbox", { name: "What do you want to check?" }).fill("Please download AnyDesk so our technician can fix your computer. Don't tell your bank.");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.locator("#result-h")).toBeVisible();
  await zoom(page);
  await page.getByText("What we checked and couldn't check").click();
  expect(await overflow(page), "result").toBeLessThanOrEqual(0);
  // The last thing on the page is fully above the bottom bar when scrolled to the end.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const gap = await page.evaluate(() => {
    const nav = document.querySelector(".bottom-nav")!.getBoundingClientRect();
    const footer = document.querySelector("footer")!.getBoundingClientRect();
    return nav.top - footer.bottom;
  });
  expect(gap).toBeGreaterThanOrEqual(-1);
  await page.screenshot({ path: "screenshots/zoom-result-phone.png", fullPage: false });
});
