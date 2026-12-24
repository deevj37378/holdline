import { expect, test, type Browser, type Page } from "@playwright/test";

const shot = (name: string, project: string) => `screenshots/${name}-${project}.png`;

async function phone(browser: Browser, project: string) {
  const ctx = await browser.newContext(project === "phone" ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } });
  return ctx.newPage();
}

async function inviteLink(page: Page) {
  const sr = page.locator(".sr-only", { hasText: "Link:" });
  const text = (await sr.textContent()) ?? "";
  return text.replace(/^.*Link:\s*/, "").trim();
}

test("two people: invite, accept, ask, answer without a refresh, and Is it really you?", async ({ browser }, info) => {
  const mum = await phone(browser, info.project.name);
  const anna = await phone(browser, info.project.name);

  // The older person invites Anna. Nothing is shared yet.
  await mum.goto("/people");
  await mum.screenshot({ path: shot("people-empty", info.project.name), fullPage: true });
  await mum.getByRole("button", { name: "Add someone I trust" }).click();
  await mum.getByLabel("What do you call them? (for example Anna)").fill("Anna");
  await mum.getByLabel("What do they call you? (for example Mum)").fill("Mum");
  await mum.getByRole("button", { name: "Make the link" }).click();
  await expect(mum.getByText("Send this from your phone:")).toBeVisible();
  const url = await inviteLink(mum);
  expect(url).toMatch(/\/join\/[A-Za-z0-9_-]{43}$/);

  // Anna opens it on her own phone: opening changes nothing; Accept does.
  await anna.goto(new URL(url).pathname);
  await expect(anna.getByRole("heading", { name: "Mum would like you to be one of their trusted people" })).toBeVisible();
  await expect(anna.getByText("What you'll never see")).toBeVisible();
  await anna.screenshot({ path: shot("people-join", info.project.name), fullPage: true });
  await anna.getByRole("button", { name: "Accept: I'll help Mum" }).click();
  // A forwarded link isn't enough: Anna is shown a code that Mum checks on a call she makes.
  await expect(anna.getByText("One more step")).toBeVisible();
  const code = ((await anna.getByRole("status").locator("p[aria-label]").textContent()) ?? "").replace(/\D/g, "");
  expect(code).toMatch(/^\d{6}$/);
  await anna.screenshot({ path: shot("people-code", info.project.name), fullPage: true });
  await anna.getByRole("link", { name: "Go to My people" }).click();
  await anna.waitForURL(/\/people/);
  await expect(anna.getByRole("heading", { name: "People I help" })).toBeVisible();
  await expect(anna.locator("li", { hasText: "Mum" }).first()).toBeVisible();

  // The same link can't be used again.
  await anna.goto(new URL(url).pathname);
  await expect(anna.getByRole("heading", { name: "You accepted" })).toBeVisible();
  const other = await phone(browser, info.project.name);
  await other.goto(new URL(url).pathname);
  await expect(other.getByRole("heading", { name: "This link doesn't work" })).toBeVisible();

  // Mum checks a message and asks Anna in one tap.
  await mum.goto("/people");
  await expect(mum.getByText("Anna", { exact: true })).toBeVisible();
  await mum.getByLabel("The code Anna reads to you").fill(code);
  await mum.getByRole("button", { name: "Confirm Anna" }).click();
  await expect(mum.getByRole("button", { name: "Ask Anna: are you contacting me right now?" })).toBeVisible();
  await mum.goto("/");
  await mum.getByRole("textbox").first().fill("Hi Mum, I dropped my phone, this is my new number. Can you send £300 today? Don't tell Dad.");
  await mum.getByRole("button", { name: /^Check/ }).first().click();
  await mum.getByRole("button", { name: "Ask Anna" }).click();
  await mum.waitForURL(/\/asks\//);
  await expect(mum.getByText("Anna:")).toBeVisible();
  await expect(mum.getByText("we couldn't alert their phone", { exact: false })).toBeVisible();
  // The second route is always there.
  await expect(mum.getByRole("link", { name: "WhatsApp" })).toBeVisible();
  await mum.screenshot({ path: shot("ask-waiting", info.project.name), fullPage: true });

  // Anna sees it waiting, reads the message and answers.
  await anna.goto("/people");
  await anna.getByRole("link", { name: "Mum would like your help" }).click();
  await expect(anna.getByRole("heading", { name: "The message they checked" })).toBeVisible();
  await expect(anna.locator("p", { hasText: "I dropped my phone" })).toBeVisible();
  await anna.screenshot({ path: shot("ask-contact", info.project.name), fullPage: true });
  await anna.getByRole("button", { name: "Don't do it" }).click();
  await expect(anna.getByText("Sent: “Don't do it”")).toBeVisible();

  // Mum's page updates by itself.
  await expect(mum.getByText("Anna says: Don't do it.")).toBeVisible({ timeout: 15_000 });
  await mum.screenshot({ path: shot("ask-answered", info.project.name), fullPage: true });

  // A payment can be asked about too: Anna sees the answers, and the screens say it's a payment.
  await mum.goto("/pay");
  const tap = (n: string) => mum.getByRole("button", { name: n, exact: true }).click();
  await tap("Someone in my family, or a friend");
  await mum.getByLabel(/Type it the way you would say it/).fill("£300");
  await tap("Next");
  await tap("A bank transfer");
  await tap("To help someone who is in trouble");
  await tap("The person or company I'm paying");
  await tap("No website");
  for (const ans of ["No", "No", "No", "Yes", "Yes"]) {
    await expect(mum.locator("legend")).toBeVisible();
    await tap(ans);
  }
  await expect(mum.locator("#result-h")).toBeVisible();
  await mum.getByRole("button", { name: "Ask Anna" }).click();
  await mum.waitForURL(/\/asks\//);
  await expect(mum.getByRole("heading", { name: "You asked for help with a payment" })).toBeVisible();
  await anna.goto(mum.url().replace(/^https?:\/\/[^/]+/, ""));
  await expect(anna.getByRole("heading", { name: "Mum would like your help with a payment" })).toBeVisible();
  await expect(anna.getByRole("heading", { name: "What they told HoldLine about the payment" })).toBeVisible();
  await expect(anna.getByText("How much: £300")).toBeVisible();
  await anna.screenshot({ path: shot("ask-payment-contact", info.project.name), fullPage: true });

  // Is it really you?
  await mum.goto("/people");
  await mum.getByRole("button", { name: "Ask Anna: are you contacting me right now?" }).click();
  await mum.waitForURL(/\/asks\//);
  await anna.goto("/people");
  await anna.getByRole("link", { name: "Mum: is it really you?" }).click();
  await anna.getByRole("button", { name: "No, it isn't me" }).click();
  await expect(mum.getByText("Anna says it isn't them.")).toBeVisible({ timeout: 15_000 });
  await mum.screenshot({ path: shot("is-it-you", info.project.name), fullPage: true });

  // A stranger sees nothing.
  const stranger = await phone(browser, info.project.name);
  await stranger.goto(new URL(mum.url()).pathname);
  await expect(stranger.getByRole("heading", { name: "This isn't available" })).toBeVisible();

  // Mum removes Anna; Anna then sees nothing.
  const askPath = new URL(mum.url()).pathname;
  await mum.goto("/people");
  await mum.getByRole("button", { name: "Remove Anna" }).click();
  await expect(mum.getByText("that's a warning sign")).toBeVisible();
  await mum.getByRole("button", { name: "Yes, remove Anna" }).click();
  await expect(mum.getByRole("button", { name: "Remove Anna" })).toHaveCount(0);
  await anna.goto(askPath);
  await expect(anna.getByRole("heading", { name: "This isn't available" })).toBeVisible();
});

test("a relative can start it, but nothing is active until the older person accepts", async ({ browser }, info) => {
  const relative = await phone(browser, info.project.name);
  const older = await phone(browser, info.project.name);
  await relative.goto("/people");
  await relative.getByRole("button", { name: "Set up HoldLine for someone" }).click();
  await relative.getByLabel("What do you call them? (for example Mum)").fill("Dad");
  await relative.getByLabel("What do they call you? (for example Anna)").fill("Sam");
  await relative.getByRole("button", { name: "Make the link" }).click();
  const url = await inviteLink(relative);
  // The relative opening their own link can't accept it.
  await relative.goto(new URL(url).pathname);
  await expect(relative.getByRole("heading", { name: "This link is for Dad" })).toBeVisible();

  await older.goto(new URL(url).pathname);
  await expect(older.getByRole("heading", { name: "Sam would like to be one of your trusted people" })).toBeVisible();
  await expect(older.getByText("No password needed")).toBeVisible();
  await older.getByRole("button", { name: "Accept: add Sam" }).click();
  await older.waitForURL(/\/people/);
  await expect(older.getByText("Sam", { exact: true })).toBeVisible();
  await expect(older.getByRole("heading", { name: "Alerts on this phone" })).toBeVisible();
  await older.screenshot({ path: shot("people-holder", info.project.name), fullPage: true });
});

test("making a passkey after joining says it's done, and the message stays", async ({ page, context }) => {
  await page.goto("/start");
  await page.getByRole("button", { name: "Continue without an account" }).click();
  await page.waitForURL(/\/cases\/new/);
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true } });
  await page.goto("/people?joined=1");
  await page.getByRole("button", { name: "Make a passkey" }).click();
  const done = page.getByText("Done. On a new phone, choose “Sign in with a passkey”.");
  await expect(done).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(done).toBeVisible();
});
