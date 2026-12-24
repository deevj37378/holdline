import { describe, expect, it } from "vitest";
import { allKeys } from "../i18n/collect";
import { es } from "@/lib/i18n/es";
import { hi } from "@/lib/i18n/hi";
import { makeT } from "@/lib/i18n/core";

const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe("translations", () => {
  let keys: string[] = [];
  it("collects the English text the translated screens can show", async () => {
    keys = await allKeys();
    expect(keys.length).toBeGreaterThan(700);
  }, 180_000);

  for (const [lang, dict] of [["es", es], ["hi", hi]] as const) {
    it(`${lang}: has every string, so no translated page mixes in English`, () => {
      expect(keys.filter((k) => !(k in dict))).toEqual([]);
    });
    it(`${lang}: keeps every {placeholder} and leaves nothing empty`, () => {
      for (const [k, v] of Object.entries(dict)) {
        expect(v.trim(), k).not.toBe("");
        expect(vars(v), k).toEqual(vars(k));
      }
    });
    it(`${lang}: official names and numbers stay as they are`, () => {
      const t = makeT(dict);
      expect(t("Call {phone}", { phone: "159" })).toContain("159");
      expect(t("This link looks like it's from {org} ({official}), but it isn't.", { org: "HSBC", official: "hsbc[.]co[.]uk" })).toContain("hsbc[.]co[.]uk");
    });
  }

  it("the never-genuine line keeps its meaning", () => {
    expect(es["We found no warning signs. That doesn't mean it's genuine."]).toMatch(/no significa que sea auténtico/);
    expect(hi["We found no warning signs. That doesn't mean it's genuine."]).toMatch(/असली है/);
  });
});
