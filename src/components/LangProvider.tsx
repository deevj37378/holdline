"use client";

import { createContext, useContext, useMemo } from "react";
import { makeT, type Dict, type Lang, type T } from "@/lib/i18n/core";

const Ctx = createContext<{ lang: Lang; t: T }>({ lang: "en", t: makeT(null) });

/** The chosen language's words, sent once from the server. English sends nothing. */
export function LangProvider({ lang, dict, children }: { lang: Lang; dict: Dict | null; children: React.ReactNode }) {
  const value = useMemo(() => ({ lang, t: makeT(dict) }), [lang, dict]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useT = () => useContext(Ctx).t;
export const useLang = () => useContext(Ctx).lang;
