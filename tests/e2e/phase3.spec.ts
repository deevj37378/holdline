import { test, expect, type Page, type Browser } from "@playwright/test";

const shot = (name: string, project: string) => `screenshots/${name}-${project}.png`;

async function makeCaseWithNamedPerson(page: Page) {
  await page.goto("/start");
  await page.getByRole("button", { name: "Continue without an account" }).click();
  await expect(page).toHaveURL(/\/cases\/new/);
  await page.getByLabel("What do you call the person you're worried about?").fill("Mum");
  await page.getByLabel("Your first name").fill("Anna");
  await page.getByLabel("What's happening?").fill("Mum says Tom phoned from a police station and needs bail money paid to Mr Hart, and not to tell anyone.");
  await page.getByRole("button", { name: /fill it in myself/ }).click();
  await page.getByRole("button", { name: "Add a claim" }).click();
  const c1 = page.getByRole("group", { name: "Claim 1" });
  await c1.getByLabel("Exact words").fill("Tom phoned from a police station");
  await c1.getByLabel("Who said it").fill("Caller saying he is Tom");
  await c1.getByLabel("In plain words").fill("Said he is her grandson Tom and is at a police station.");
  await c1.getByLabel("Who they say they are").selectOption("family_or_friend");
  await c1.getByText("More details (optional)").click();
  await c1.getByLabel("A real person who could confirm it (optional)").fill("Tom");
  await page.getByRole("button", { name: "Save the case" }).click();
  await expect(page).toHaveURL(/\/cases\/[0-9a-f-]{36}$/, { timeout: 45_000 }); // saving runs the website checks
}

async function linkFromShareBox(page: Page) {
  const msg = await page.locator("p.break-words").first().innerText();
  const url = msg.match(/https?:\/\/\S+\/s\/[A-Za-z0-9_-]+/)?.[0];
  expect(url).toBeTruthy();
  return url!;
}

async function stranger(browser: Browser, info: { project: { use: { viewport?: { width: number; height: number } | null } } }) {
  const ctx = await browser.newContext({ viewport: info.project.use.viewport ?? undefined });
  return { ctx, page: await ctx.newPage() };
}

test("people check: a named person answers through a link, and code updates the claim", async ({ page, browser }, info) => {
  await makeCaseWithNamedPerson(page);
  await expect(page.getByText("Ask the person named in the story")).toBeVisible();
  // The next step jumps straight to the claim, already open.
  await page.getByRole("link", { name: "Send them a question" }).click();
  await page.getByRole("button", { name: "Send Tom a question" }).click();
  await page.getByRole("button", { name: "Make the link" }).click();
  await expect(page.getByText("Send this from your phone:")).toBeVisible();
  await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);
  await page.screenshot({ path: shot("people-check-share", info.project.name), fullPage: true });
  const url = await linkFromShareBox(page);

  const tom = await stranger(browser, info);
  const res = await tom.page.goto(url);
  expect(res?.headers()["referrer-policy"]).toBe("no-referrer");
  expect(res?.headers()["x-robots-tag"]).toContain("noindex");
  await expect(tom.page.getByText("Anna is asking you one question")).toBeVisible();
  await expect(tom.page.getByRole("heading", { name: /Have you been in touch with Mum/ })).toBeVisible();
  // The page shows only the question, never case details.
  await expect(tom.page.getByText("Mr Hart")).toHaveCount(0);
  await tom.page.screenshot({ path: shot("people-check-answer", info.project.name), fullPage: true });
  await tom.page.getByRole("button", { name: "No, that's not true" }).click();
  await expect(tom.page.getByText("Anna will see your answer")).toBeVisible();
  // Single use
  await tom.page.goto(url);
  await expect(tom.page.getByText("already been answered")).toBeVisible();
  // And a stranger can't open the case itself
  await tom.page.goto(page.url());
  await expect(tom.page).toHaveURL(/\/start|\/cases\//);
  await expect(tom.page.getByText("Said he is her grandson Tom")).toHaveCount(0);
  await tom.ctx.close();

  await page.reload();
  await expect(page.locator("#claims").getByText("Doesn't match", { exact: true }).first()).toBeVisible();
  await page.getByText("Links you've sent").click();
  await expect(page.getByText(/answer: no/)).toBeVisible();
});

test("check it together: quiet mode, then sharing adds their account and shows where stories differ", async ({ page, browser }, info) => {
  await makeCaseWithNamedPerson(page);
  await page.getByRole("button", { name: "Make a link for Mum" }).click();
  await expect(page.getByText("Can we look at this payment together? You decide what to share.")).toBeVisible();
  const url = await linkFromShareBox(page);

  const mum = await stranger(browser, info);
  await mum.page.goto(url);
  // The watch question comes first, before any notes or names are shown.
  await expect(mum.page.getByRole("heading", { name: /Is someone on the phone with you now/ })).toBeVisible();
  await mum.page.getByRole("button", { name: "Yes" }).click();
  await expect(mum.page.getByText("You can finish this later. Call someone you trust from another phone.")).toBeVisible();
  await expect(mum.page.getByText(/scam/i)).toHaveCount(0);
  await mum.page.screenshot({ path: shot("together-quiet", info.project.name), fullPage: true });
  await mum.page.getByRole("button", { name: "Start again" }).click();
  await mum.page.getByRole("button", { name: "No", exact: true }).click();
  await expect(mum.page.getByRole("heading", { name: "Hello Mum." })).toBeVisible();
  await mum.page.getByRole("button", { name: "Start", exact: true }).click();
  await mum.page.getByRole("textbox").fill("The money goes to a solicitor called Ms Grey for Tom's bail.");
  await mum.page.getByRole("button", { name: "Next", exact: true }).click();
  await mum.page.getByRole("button", { name: "Finish now" }).click();
  await expect(mum.page.getByText("Nothing has been sent yet.")).toBeVisible();
  await mum.page.screenshot({ path: shot("together-review", info.project.name), fullPage: true });
  await mum.page.getByRole("button", { name: "Share my answers with Anna" }).click();
  await expect(mum.page.getByText("It's still your decision")).toBeVisible();
  await mum.ctx.close();

  await page.reload();
  await expect(page.getByText(/^What Mum shared through a link/)).toBeVisible();
  await page.getByRole("heading", { name: "Activity" }).click();
  await expect(page.getByText("Mum: Shared their answers")).toBeVisible();

  // Facts by hand (no AI in tests): who the money goes to, in each account.
  await page.getByRole("heading", { name: "Add another account of the story" }).click();
  await page.getByText("Add a detail by hand").click();
  const form = page.locator("#add-account");
  const accounts = form.getByLabel("Which account");
  await accounts.selectOption({ index: 0 });
  await form.getByLabel("What kind of detail").selectOption("payee");
  await form.getByLabel("The exact words from that account").fill("paid to Mr Hart");
  await form.getByLabel("In short (optional)").fill("Mr Hart");
  await form.getByRole("button", { name: "Add the detail" }).click();
  await expect(form.getByText("Added “Mr Hart”.")).toBeVisible();
  await page.reload();
  await page.getByRole("heading", { name: "Add another account of the story" }).click();
  await page.getByText("Add a detail by hand").click();
  await accounts.selectOption({ index: 1 });
  await form.getByLabel("What kind of detail").selectOption("payee");
  await form.getByLabel("The exact words from that account").fill("a solicitor called Ms Grey");
  await form.getByLabel("In short (optional)").fill("Ms Grey");
  await form.getByRole("button", { name: "Add the detail" }).click();
  await expect(form.getByText("Added “Ms Grey”.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "These accounts differ" })).toBeVisible();
  await expect(page.getByText("not a sign anyone is lying")).toBeVisible();
  await expect(page.getByText("Differs from an earlier account")).toBeVisible();
  await page.getByRole("heading", { name: "These accounts differ" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: shot("story-differs", info.project.name), fullPage: true });
});

test("a link can be turned off, and the family circle shares the work", async ({ page, browser }, info) => {
  await makeCaseWithNamedPerson(page);
  await page.getByRole("button", { name: "Make a link for Mum" }).click();
  const url = await linkFromShareBox(page);
  await page.reload();
  await page.getByText("Links you've sent").click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByText("Turned off", { exact: true })).toBeVisible();
  const other = await stranger(browser, info);
  await other.page.goto(url);
  await expect(other.page.getByRole("heading", { name: "This link isn't working" })).toBeVisible();

  // Circle
  await page.getByRole("link", { name: /Family helpers/ }).click();
  await page.getByLabel("Invite a helper").fill("Sam");
  await page.getByRole("button", { name: "Make an invite link" }).click();
  const invite = await linkFromShareBox(page);
  await other.page.goto(invite);
  await other.page.getByLabel("Your first name").fill("Sam");
  await other.page.getByRole("button", { name: "Join", exact: true }).click();
  await expect(other.page).toHaveURL(/\/cases\/[0-9a-f-]{36}$/);
  await expect(other.page.getByText("You're the helper")).toBeVisible();
  // Helpers can't invite or delete
  await other.page.getByRole("link", { name: /Family helpers/ }).click();
  await expect(other.page.getByLabel("Invite a helper")).toHaveCount(0);
  await other.ctx.close();

  await page.reload();
  await expect(page.getByText("Helper", { exact: true })).toBeVisible();
  await page.getByLabel("Who should lead?").selectOption({ label: "Anna" });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Leading the conversations: Anna")).toBeVisible();
  await expect(page.getByLabel("Who should lead?")).toHaveValue(/.+/);
  await page.getByLabel("New task").fill("Find the bank's number on the back of Mum's card");
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Find the bank's number on the back of Mum's card")).toBeVisible();
  await page.getByLabel("New note").fill("We love you and we're not cross.");
  await page.getByLabel("Mum may see this").check();
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText("We love you and we're not cross.")).toBeVisible();
  await page.screenshot({ path: shot("circle", info.project.name), fullPage: true });
});
