// Manual: node tests/live/lang.mjs — chooses Spanish then Hindi on the live site at 375 and 1280, runs a made-up check, screenshots, checks no sideways scroll.
import { chromium } from "@playwright/test";
const base = process.env.LIVE_URL ?? "https://holdline-pi.vercel.app";
const b = await chromium.launch();
let ok = true;
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
for (const [name, vp] of [["phone", { width: 375, height: 812 }], ["desktop", { width: 1280, height: 900 }]]) {
  const p = await b.newPage({ viewport: vp, isMobile: name === "phone" });
  await p.goto(base + "/");
  await p.getByLabel("Language / Idioma / भाषा").selectOption("es");
  await p.getByRole("heading", { level: 1, name: "¿Qué quiere comprobar?" }).waitFor();
  await p.getByRole("textbox").first().fill("Mum I lost my phone, this is my new number. Please don't tell Dad. Can you send £300 today?");
  await p.getByRole("button", { name: "Comprobar", exact: true }).click();
  await p.getByText("Le pide que lo mantenga en secreto.").first().waitFor({ timeout: 40000 });
  const heading = await p.locator("h2").first().innerText();
  console.log(name, "es result:", heading, "lang", await p.locator("html").getAttribute("lang"), "overflow", await wide(p));
  await p.screenshot({ path: `screenshots/live-es-result-${name}.png`, fullPage: true });
  for (const [lang, path, h1] of [["hi", "/emergency", "कुछ हो चुका है"], ["hi", "/pay", null], ["hi", "/people", null]]) {
    await p.context().addCookies([{ name: "holdline-lang", value: lang, url: base }]);
    await p.goto(base + path);
    if (h1) await p.getByRole("heading", { level: 1, name: h1 }).waitFor();
    const o = await wide(p);
    if (o > 0) ok = false;
    console.log(name, lang, path, "h1:", await p.locator("h1").first().innerText(), "overflow", o);
    await p.screenshot({ path: `screenshots/live-${lang}${path.replace(/\//g, "-")}-${name}.png`, fullPage: true });
  }
  await p.context().addCookies([{ name: "holdline-lang", value: "es", url: base }]);
  await p.goto(base + "/privacy");
  console.log(name, "privacy notice:", await p.getByText("Esta página solo está en inglés por ahora.").isVisible());
  await p.context().clearCookies();
}
await b.close();
process.exit(ok ? 0 : 1);
