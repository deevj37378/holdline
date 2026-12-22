import { test, expect, type Page } from "@playwright/test";

const shot = (name: string, project: string) => `screenshots/${name}-${project}.png`;

async function makeCase(page: Page) {
  await page.goto("/start");
  await page.getByRole("button", { name: "Continue without an account" }).click();
  await expect(page).toHaveURL(/\/cases\/new/);
  await page.getByLabel("What do you call the person you're worried about?").fill("Mum");
  await page.getByLabel("What's happening?").fill("The bank called Mum and told her to move her savings to a safe account. Don't tell your family, they said.");
  await page.getByRole("button", { name: /fill it in myself/ }).click();
  await page.getByRole("button", { name: "Save the case" }).click();
  await expect(page).toHaveURL(/\/cases\/[0-9a-f-]{36}$/);
}

async function say(page: Page, text: string, moves: string[]) {
  await page.getByLabel("What would you say?").fill(text);
  for (const m of moves) await page.getByRole("checkbox", { name: m }).check();
  await page.getByRole("button", { name: "Say it" }).click();
  await expect(page.getByText(text, { exact: true })).toBeVisible();
}

test("practice without AI: a bad start ends the call, trying again from a line can earn a pause", async ({ page }, info) => {
  await makeCase(page);
  await page.getByRole("link", { name: "Practise talking to Mum" }).click();
  await expect(page.getByText("the real Mum may react differently")).toBeVisible();
  await page.getByLabel(/Defensive/).check();
  await page.getByLabel(/Practise without AI/).check();
  await page.getByRole("button", { name: "Start practising" }).click();
  await expect(page).toHaveURL(/rehearse\/[0-9a-f-]{36}$/);

  await say(page, "Mum, you've been scammed.", ["− Accuses"]);
  await say(page, "How could you fall for that? Look at all these articles.", ["− Shames", "− Piles on evidence"]);
  await expect(page.getByText("Mum ended the call")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Lines that closed it" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "One line, rewritten" })).toBeVisible();
  await page.screenshot({ path: shot("rehearsal-ended", info.project.name), fullPage: true });

  // Try again from the first line
  await page.getByRole("button", { name: "Try again from here" }).first().click();
  await expect(page.getByText("tried again")).toBeVisible();
  await say(page, "I've been thinking about you. What did they say would happen?", ["＋ Asks an open question", "＋ Shares a feeling without blame"]);
  await say(page, "So they told you your savings weren't safe. That would frighten anyone.", ["＋ Listens and reflects back", "＋ Makes it normal"]);
  await say(page, "It's your money and your decision. Could we ring the number on your card together?", ["＋ Leaves the choice with them", "＋ Offers to check together"]);
  await say(page, "What would help you feel sure? I just want to understand.", ["＋ Asks an open question", "＋ Listens and reflects back"]);
  await say(page, "You decide. Could we look at it together first?", ["＋ Leaves the choice with them", "＋ Offers to check together"]);
  await say(page, "Would you wait until Monday before sending any more?", ["＋ Asks for a pause", "＋ Shares a feeling without blame"]);
  await expect(page.getByText("Mum agreed to pause before the next payment")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Lines that opened the conversation" })).toBeVisible();
  await page.screenshot({ path: shot("rehearsal-pause", info.project.name), fullPage: true });

  await page.getByRole("link", { name: "Make a call card for the real conversation" }).click();
  await expect(page.getByRole("heading", { name: "Talking to Mum" })).toBeVisible();
  await expect(page.getByText("From your practice.")).toBeVisible();
  await expect(page.getByText("A pause, not a confession")).toBeVisible();
  await page.screenshot({ path: shot("call-card", info.project.name), fullPage: true });
});

test("method page explains that numbers are design choices", async ({ page }) => {
  await page.goto("/method");
  await expect(page.getByText("not a validated psychological model")).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
});
