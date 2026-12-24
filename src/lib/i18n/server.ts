import "server-only";
import { cookies } from "next/headers";
import { isLang, makeT, type Dict, type Lang, type T } from "./core";
import { es } from "./es";
import { hi } from "./hi";

export const LANG_COOKIE = "holdline-lang";
const DICTS: Record<Lang, Dict | null> = { en: null, es, hi };

export async function getLang(): Promise<Lang> {
  const v = (await cookies().catch(() => null))?.get(LANG_COOKIE)?.value;
  return isLang(v) ? v : "en";
}
export const dictFor = (lang: Lang) => DICTS[lang];
export async function getT(): Promise<{ lang: Lang; t: T }> {
  const lang = await getLang();
  return { lang, t: makeT(DICTS[lang]) };
}
