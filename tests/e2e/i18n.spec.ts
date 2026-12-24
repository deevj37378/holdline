import { test, expect } from "@playwright/test";

test("languages: the menu sets the page language, translated pages are fully translated, others say so", async ({ page, baseURL }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.getByLabel("Language / Idioma / भाषा").selectOption("es");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("¿Qué quiere comprobar?");
  await expect(page.getByText("Traducción automática, aún no revisada por una persona.")).toBeVisible();
  await expect(page.getByRole("navigation").getByRole("link", { name: "Ayuda ya" }).first()).toBeVisible();

  // A real check in Spanish: the heading and reasons translate, the quote stays as written.
  await page.getByRole("textbox").first().fill("Mum I lost my phone, this is my new number. Please don't tell Dad. Can you send £300 today?");
  await page.getByRole("button", { name: "Comprobar", exact: true }).click();
  await expect(page.getByText("Please don't tell Dad", { exact: false }).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Le pide que lo mantenga en secreto.").first()).toBeVisible();

  // A page that isn't translated says so instead of mixing languages.
  await page.goto("/privacy");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByText("Esta página solo está en inglés por ahora.")).toBeVisible();

  // Hindi on Help now.
  await page.context().addCookies([{ name: "holdline-lang", value: "hi", url: baseURL! }]);
  await page.goto("/emergency");
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("कुछ हो चुका है");
  await expect(page.getByText("मशीन अनुवाद, अभी किसी व्यक्ति ने इसकी जाँच नहीं की है।")).toBeVisible();

  // Back to English.
  await page.getByLabel("Language / Idioma / भाषा").selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Something has already happened");
});
