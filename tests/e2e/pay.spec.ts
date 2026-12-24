import { test, expect, type Page } from "@playwright/test";

const shot = (name: string, project: string) => `screenshots/${name}-${project}.png`;
const tap = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();

test("about to pay: a bank caller moving savings gives Stop, with 'only your bank can stop a payment'", async ({ page }, info) => {
  await page.goto("/");
  await page.getByRole("link", { name: "I'm about to pay someone" }).click();
  await expect(page.getByText("Question 1 of 6")).toBeVisible();
  await tap(page, "My bank, the police or a government office");
  await page.getByLabel(/Type it the way you would say it/).fill("£4,000");
  await tap(page, "Next");
  await tap(page, "A bank transfer");
  await tap(page, "To keep my money safe");
  // Back works, and the answer can be changed.
  await tap(page, "Back");
  await expect(page.getByText("Question 4 of 6")).toBeVisible();
  await tap(page, "To keep my money safe");
  await tap(page, "Someone who said they were from my bank, the police or the government");
  await tap(page, "No website");
  await expect(page.getByText("A few more questions")).toBeVisible();
  // Up to five follow-ups, each with "I'm not sure".
  for (const [q, ans] of [["on the phone", "No"], ["keep it secret", "Yes"], ["what to say if your bank asks", "No"], ["give you the account details", "Yes"], ["changed recently", "I'm not sure"]]) {
    await expect(page.locator("legend")).toContainText(q);
    await expect(page.getByRole("button", { name: "I'm not sure" })).toBeVisible();
    await tap(page, ans);
  }
  await expect(page.getByRole("heading", { name: "Stop. Don't click, pay or reply." })).toBeVisible();
  await expect(page.getByText("HoldLine can't stop a payment. Only your bank can.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remind me in 1 hour" })).toBeVisible();
  await page.screenshot({ path: shot("pay-stop", info.project.name), fullPage: true });
});

test("about to pay: a builder's invoice to the usual account finds no warning signs", async ({ page }) => {
  await page.goto("/pay");
  await tap(page, "A company, shop, landlord or tradesperson");
  await tap(page, "I'm not sure");
  await tap(page, "A bank transfer");
  await tap(page, "A bill, an invoice or work done");
  await tap(page, "The person or company I'm paying");
  await tap(page, "No website");
  const answers: Record<string, string> = {
    "Are they on the phone or messaging you right now?": "No",
    "Did they ask you to keep it secret?": "No",
    "Did they tell you what to say if your bank asks about it, or to give your bank a reason that isn't true?": "No",
    "Did they give you the account details to pay into?": "Yes",
    "Have the account details changed recently, or are they different from last time?": "No",
    "Did they get in touch with you first?": "No",
  };
  for (const [q, ans] of Object.entries(answers).slice(0, 5)) {
    await expect(page.locator("legend")).toHaveText(q);
    await tap(page, ans);
  }
  await expect(page.locator("#result-h")).toHaveText(/We found no warning signs/);
});

test("about to pay: someone on the phone switches to a quiet screen", async ({ page }, info) => {
  await page.goto("/pay");
  await tap(page, "Someone in my family, or a friend");
  await tap(page, "I'm not sure");
  await tap(page, "A bank transfer");
  await tap(page, "To help someone who is in trouble");
  await tap(page, "The person or company I'm paying");
  await tap(page, "No website");
  await expect(page.locator("legend")).toHaveText("Are they on the phone or messaging you right now?");
  await tap(page, "Yes");
  for (const q of ["Did they ask you to keep it secret", "Did they tell you what to say", "Did they give you the account details", "Have the account details changed"]) {
    await expect(page.locator("legend")).toContainText(q);
    await tap(page, q.startsWith("Did they give") ? "Yes" : "I'm not sure");
  }
  await expect(page.getByRole("heading", { name: "You don't have to decide now." })).toBeVisible();
  await expect(page.getByText(/Stop|scam/)).toHaveCount(0);
  await page.screenshot({ path: shot("pay-quiet", info.project.name), fullPage: true });
  await tap(page, "Show me what HoldLine found");
  await expect(page.locator("#result-h")).toHaveText(/Check another way first/);
  await expect(page.getByText("Ring them on the number you already had.")).toBeVisible();
});

test("about to pay: being told what to say to the bank is Stop, with the FTC's words, and the advice is about paying", async ({ page }) => {
  await page.goto("/pay");
  await tap(page, "A company, shop, landlord or tradesperson");
  await tap(page, "I'm not sure");
  await tap(page, "A bank transfer");
  await tap(page, "Something I'm buying");
  await tap(page, "The person or company I'm paying");
  await tap(page, "No website");
  for (const ans of ["No", "No", "Yes"]) await tap(page, ans);
  for (let i = 0; i < 4; i++) {
    if (await page.locator("#result-h").waitFor({ timeout: 1500 }).then(() => true, () => false)) break;
    await tap(page, "No");
  }
  await expect(page.locator("#result-h")).toHaveText(/^Stop/);
  await expect(page.getByText("clear sign of a scam", { exact: false }).first()).toBeAttached();
  await expect(page.getByText("Don't pay. Talk to someone you trust first.")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("the message");
});
