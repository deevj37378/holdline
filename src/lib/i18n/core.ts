/**
 * Languages. English is the source; Spanish and Hindi are machine translated and not yet reviewed
 * by a person. Keys are the English text itself, so English needs no dictionary. Quotes from a
 * message, official names, phone numbers and web addresses are never translated.
 */
export const LANGS = ["en", "es", "hi"] as const;
export type Lang = (typeof LANGS)[number];
export type Dict = Record<string, string>;
export type T = (english: string, vars?: Record<string, string | number>) => string;

export const LANG_NAMES: Record<Lang, string> = { en: "English", es: "Español", hi: "हिन्दी" };
/** For speech and the page's lang attribute. */
export const LANG_TAGS: Record<Lang, string> = { en: "en", es: "es", hi: "hi" };
export const MACHINE_NOTE: Record<Lang, string> = {
  en: "",
  es: "Traducción automática, aún no revisada por una persona.",
  hi: "मशीन अनुवाद, अभी किसी व्यक्ति ने इसकी जाँच नहीं की है।",
};
export const NOT_TRANSLATED: Record<Lang, string> = {
  en: "",
  es: "Esta página solo está en inglés por ahora.",
  hi: "यह पेज अभी केवल अंग्रेज़ी में है।",
};

export const isLang = (x: unknown): x is Lang => typeof x === "string" && (LANGS as readonly string[]).includes(x);

export function fill(s: string, vars?: Record<string, string | number>) {
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

export function makeT(dict: Dict | null): T {
  return (s, vars) => fill(dict?.[s] ?? s, vars);
}

/** English: the identity. Lib functions default to it. */
export const en: T = makeT(null);
