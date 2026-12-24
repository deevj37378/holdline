// Section 6 journeys 3, 4, 5, 6 and 13 on the live site, each person in their own browser profile, phone size.
// Made-up content and "Test" names only. Every account is deleted at the end.
// Mum's browser is a visible Chrome window, because only real Chrome can subscribe to push alerts.
// Needs PROD_ENV=<path to a pulled env file> to check the database after the reminder and after deletion;
// the file is read here and never printed.
// Run: PROD_ENV=/path/prod.env node tests/live/journeys-people.mjs
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import postgres from "postgres";

const BASE = process.env.BASE ?? "https://holdline-pi.vercel.app";
const env = Object.fromEntries(
  readFileSync(process.env.PROD_ENV, "utf8")
    .split("\n")
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]),
);
const sql = postgres(env.DATABASE_URL_UNPOOLED || env.DATABASE_URL, { max: 1, ssl: "require" });

const t0 = Date.now();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), `${((Date.now() - t0) / 60000).toFixed(1).padStart(5)}m`, ...a);
const results = [];
const record = (n, ok, note) => {
  results.push({ journey: n, ok, note });
  log(`JOURNEY ${n}: ${ok === null ? "WAITING" : ok ? "PASS" : "FAIL"} — ${note}`);
};
const vp = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, baseURL: BASE };
const chrome = await chromium.launch({ channel: "chrome", headless: false });
const headless = await chromium.launch();
const mumCtx = await chrome.newContext({ ...vp, isMobile: false });
await mumCtx.grantPermissions(["notifications"], { origin: BASE });
const annaCtx = await headless.newContext(vp);
const benCtx = await headless.newContext(vp);
let mum = await mumCtx.newPage();
const anna = await annaCtx.newPage();
const ben = await benCtx.newPage();
const shot = (p, n) => p.screenshot({ path: `screenshots/live-journey-${n}.png`, fullPage: true }).catch(() => {});
const userId = async (p) => (await (await p.request.get("/api/auth/get-session")).json())?.user?.id ?? null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let mumId = null;
let askId = null;
let reminderAt = null;
let reminderSet = false;

try {
  // ---- Journey 3: a daughter invites her mother; the mother accepts on her own phone with no password, then adds a passkey.
  await anna.goto("/people");
  await anna.getByRole("button", { name: "Set up HoldLine for someone" }).click();
  await anna.getByLabel(/What do you call them\?/).fill("Test");
  await anna.getByLabel(/What do they call you\?/).fill("Test A");
  await anna.getByRole("button", { name: "Make the link" }).click();
  const sr = await anna.locator(".sr-only", { hasText: "Link:" }).textContent();
  await mum.goto(new URL(sr.replace(/^.*Link:\s*/, "").trim()).pathname);
  const pwdFields = await mum.locator('input[type="password"]').count();
  await mum.getByRole("button", { name: /^Accept/ }).click();
  // She accepted on her own phone, but anyone can claim to be family: she calls her daughter on the number she
  // already has, and types the code on her daughter's screen.
  await mum.getByText("One more step").first().waitFor();
  mumId = await userId(mum);
  const askBeforeCode = await mum.getByRole("button", { name: "Ask Test A: are you contacting me right now?" }).isVisible();
  await anna.goto("/people");
  const code = ((await anna.locator("p[aria-label]").filter({ hasText: /^\d{3} \d{3}$/ }).first().getAttribute("aria-label")) ?? "").replace(/\D/g, "");
  await mum.goto("/people");
  await mum.getByLabel("The code Test A reads to you").fill(code);
  await mum.getByRole("button", { name: "Confirm Test A" }).click();
  await mum.getByRole("button", { name: "Ask Test A: are you contacting me right now?" }).waitFor();
  // Passkey, with a virtual authenticator standing in for the phone's fingerprint.
  const cdp = await mumCtx.newCDPSession(mum);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true } });
  await mum.goto("/people?joined=1");
  await mum.getByRole("button", { name: "Make a passkey" }).click();
  await mum.getByText("Done. On a new phone, choose “Sign in with a passkey”.").waitFor({ timeout: 30_000 });
  const [{ n: passkeys }] = await sql`select count(*)::int as n from passkey where user_id = ${mumId}`;
  await shot(mum, "3-passkey");
  record(3, pwdFields === 0 && !askBeforeCode && passkeys === 1, `accepted with ${pwdFields} password fields; could ask before the code: ${askBeforeCode}; confirmed with the code on her daughter's screen; passkey rows: ${passkeys}`);

  // A second trusted person (Test B), added by the mother, confirmed with a code.
  await mum.getByRole("button", { name: /Add someone/ }).first().click();
  await mum.getByLabel("What do you call them? (for example Anna)").fill("Test B");
  await mum.getByLabel("What do they call you? (for example Mum)").fill("Test");
  await mum.getByRole("button", { name: "Make the link" }).click();
  const sr2 = await mum.locator(".sr-only", { hasText: "Link:" }).textContent();
  await ben.goto(new URL(sr2.replace(/^.*Link:\s*/, "").trim()).pathname);
  await ben.getByRole("button", { name: /^Accept/ }).click();
  await ben.getByText("One more step").waitFor();
  const code2 = ((await ben.getByRole("status").locator("p[aria-label]").textContent()) ?? "").replace(/\D/g, "");
  await mum.goto("/people");
  await mum.getByLabel("The code Test B reads to you").fill(code2);
  await mum.getByRole("button", { name: "Confirm Test B" }).click();
  await mum.getByRole("button", { name: "Ask Test B: are you contacting me right now?" }).waitFor();
  log("Test B added");

  // ---- Journey 5: "Is it really you?" gets a "No", and the mother is told what to do.
  await mum.getByRole("button", { name: "Ask Test A: are you contacting me right now?" }).click();
  await mum.waitForURL(/\/asks\//);
  const iyUrl = new URL(mum.url()).pathname;
  await anna.goto(iyUrl);
  await anna.getByRole("button", { name: "No, it isn't me" }).click();
  await anna.getByText(/Sent/).first().waitFor();
  await mum.goto(iyUrl);
  await mum.getByText("Test A says it isn't them.").waitFor({ timeout: 20_000 });
  const told = await mum.locator("main").innerText();
  await shot(mum, "5-not-me");
  record(5, /Hang up|stop replying/i.test(told), `mother sees "Test A says it isn't them." and: ${(told.match(/Hang up[^\n]*/) ?? ["(no advice found)"])[0].slice(0, 120)}`);

  // ---- Journey 6, part 1: told to move savings to a "safe account": Stop, and she asks her person.
  await mum.goto("/");
  await mum.getByRole("textbox").first().fill("Test Bank fraud team: your account has been compromised. Move your savings to a safe account today to protect them. Do not tell branch staff.");
  const started = Date.now();
  await mum.getByRole("button", { name: "Check", exact: true }).click();
  await mum.locator("#result-h").waitFor({ timeout: 30_000 });
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  const res = (await mum.locator("#result-h").innerText()).trim();
  await mum.getByRole("button", { name: "Ask Test A" }).click();
  await mum.waitForURL(/\/asks\//);
  askId = mum.url().split("/asks/")[1];
  log(`safe-account check: "${res}" in ${secs}s; asked Test A (${askId.slice(0, 8)}…)`);

  // Part 2: the payment, then "Remind me in 1 hour" and close the app.
  await mum.goto("/pay");
  const options = ["Another account of my own", "A bank transfer", "To keep my money safe", "Someone who said they were from my bank, the police or the government", "No website", "Show me what HoldLine found"];
  const shown = () => mum.locator("#result-h").waitFor({ timeout: 800 }).then(() => true, () => false);
  for (let i = 0; i < 18 && !(await shown()); i++) {
    let done = false;
    for (const name of options) {
      const btn = mum.getByRole("button", { name, exact: true }).first();
      if (await btn.isVisible().catch(() => false)) {
        await btn.click();
        done = true;
        break;
      }
    }
    if (!done && (await mum.getByText("How much is it?", { exact: true }).isVisible().catch(() => false))) {
      await mum.locator("main input").first().fill("£12,000");
      await mum.getByRole("button", { name: "Next", exact: true }).click();
      done = true;
    }
    // Every yes/no question: yes, as the caller said (on the phone now, keep it secret, something bad will happen…).
    if (!done) await mum.getByRole("button", { name: "Yes", exact: true }).first().click();
    await sleep(400);
  }
  const payRes = (await mum.locator("#result-h").innerText()).trim();
  await mum.getByRole("button", { name: "Remind me in 1 hour" }).click();
  const remind = mum.getByText(/We'll remind you on|couldn't be set in this browser|can't show alerts|aren't on/).first();
  await remind.waitFor({ timeout: 20_000 });
  const remindMsg = (await remind.innerText()).trim();
  reminderSet = /We'll remind you on/.test(remindMsg);
  reminderAt = Date.now() + 3600_000;
  await shot(mum, "6-reminder");
  record("6a", /Stop/i.test(res) && /Stop/i.test(payRes), `message → "${res}" (${secs}s), asked Test A; payment → "${payRes}"; reminder: "${remindMsg.slice(0, 90)}"`);

  // ---- Journey 4: she locks her phone (every page closed). Test A doesn't answer; Test B is asked after 10 minutes.
  await mum.close();
  log("mother's app closed");
  const bSees = async () => {
    await ben.goto("/people");
    return ben.getByRole("link", { name: /Test would like your help/ }).isVisible();
  };
  const bEarly = await bSees();
  let bAt = null;
  for (let i = 0; i < 20 && !bAt; i++) {
    await sleep(60_000);
    if (await bSees()) bAt = Date.now();
  }
  const handOnMin = bAt ? ((bAt - (reminderAt - 3600_000)) / 60000).toFixed(1) : null;
  if (bAt) {
    await ben.goto(`/asks/${askId}`);
    await ben.getByRole("button", { name: "I'll call you" }).click();
    await ben.getByText(/Sent/).first().waitFor();
  }
  mum = await mumCtx.newPage();
  await mum.goto(`/asks/${askId}`);
  const mumSees = await mum.getByText(/Test B.*(will call you|I'll call you)/).first().waitFor({ timeout: 20_000 }).then(() => true, () => false);
  await shot(mum, "4-answer");
  await mum.close();
  record(4, !bEarly && Boolean(bAt) && mumSees, `B asked before 10 min: ${bEarly}; B asked at about ${handOnMin} min; B answered "I'll call you"; mother sees it: ${mumSees}`);

  // ---- Journey 6, part 3: the reminder an hour later with the app closed (server side; a real phone is "waiting for Deev").
  if (!reminderSet) {
    record("6b", null, "waiting for Deev: this test browser can't subscribe to push, so the site offered the calendar file instead (as designed); the hour-later alert needs a real phone");
  } else while (Date.now() < reminderAt + 6 * 60_000) {
    const [r] = await sql`select sent_at from reminder where user_id = ${mumId} order by created_at desc limit 1`;
    if (r?.sent_at) break;
    await sleep(60_000);
  }
  if (reminderSet) {
  const [r] = await sql`select due_at, sent_at from reminder where user_id = ${mumId} order by created_at desc limit 1`;
  const [p] = await sql`select last_ok_at from push_subscription where user_id = ${mumId} order by created_at desc limit 1`;
  record("6b", Boolean(r?.sent_at && p?.last_ok_at && p.last_ok_at >= r.due_at), `reminder due ${r?.due_at?.toISOString?.()}, sent ${r?.sent_at?.toISOString?.() ?? "never"}; push service accepted it at ${p?.last_ok_at?.toISOString?.() ?? "never"}`);
  }
} catch (e) {
  log("FAILED:", e.message.split("\n")[0]);
  await shot(mum, "fail-mum");
  await shot(anna, "fail-anna");
  await shot(ben, "fail-ben");
  process.exitCode = 1;
} finally {
  // ---- Journey 13: the mother downloads her data and deletes her account; nothing of hers is left.
  try {
    if (mum.isClosed()) mum = await mumCtx.newPage();
    const dl = await mum.request.get("/account/download");
    const data = await dl.json();
    await mum.goto("/account");
    await mum.getByRole("button", { name: "Delete my account" }).click();
    await mum.getByLabel("Type DELETE to confirm").fill("DELETE");
    await mum.getByRole("button", { name: "Delete everything now" }).click();
    await mum.waitForURL(/deleted=1/);
    // Every text column in every table, searched for her ID.
    const cols = await sql`select table_name, column_name from information_schema.columns where table_schema = 'public' and data_type = 'text'`;
    const left = [];
    for (const c of cols) {
      const [{ n }] = await sql.unsafe(`select count(*)::int as n from "${c.table_name}" where "${c.column_name}" = $1`, [mumId]);
      if (n) left.push(`${c.table_name}.${c.column_name}: ${n}`);
    }
    record(13, dl.ok() && Boolean(data.exportedAt) && left.length === 0, `download ${dl.status()} with ${Object.keys(data).length} sections; after deletion, rows with her ID in any column: ${left.length ? left.join(", ") : "none"}`);
  } catch (e) {
    record(13, false, e.message.split("\n")[0]);
  }
  for (const [p, n] of [[anna, "Test A"], [ben, "Test B"]]) {
    try {
      await p.goto("/account");
      await p.getByRole("button", { name: "Delete my account" }).click();
      await p.getByLabel("Type DELETE to confirm").fill("DELETE");
      await p.getByRole("button", { name: "Delete everything now" }).click();
      await p.waitForURL(/deleted=1/);
      log("deleted", n);
    } catch (e) {
      log("COULD NOT DELETE", n, e.message.split("\n")[0]);
    }
  }
  console.log(JSON.stringify(results));
  await sql.end();
  await chrome.close();
  await headless.close();
}
