"use client";

import { useRouter } from "next/navigation";
import { LANGS, LANG_NAMES, MACHINE_NOTE, type Lang } from "@/lib/i18n/core";
import { useLang } from "./LangProvider";

/** Language choice, kept in a cookie on this device. */
export function LanguageMenu() {
  const lang = useLang();
  const router = useRouter();
  return (
    <div className="grid gap-1">
      <label className="flex flex-wrap items-center gap-2">
        <span>Language / Idioma / भाषा</span>
        <select
          className="field min-h-12 w-full max-w-xs py-1"
          value={lang}
          onChange={(e) => {
            const v = e.target.value as Lang;
            document.cookie = `holdline-lang=${v}; path=/; max-age=31536000; samesite=lax; secure`;
            router.refresh();
          }}
        >
          {LANGS.map((l) => (
            <option key={l} value={l}>
              {LANG_NAMES[l]}
              {l === "en" ? "" : l === "es" ? " (traducción automática)" : " (मशीन अनुवाद)"}
            </option>
          ))}
        </select>
      </label>
      {lang !== "en" && <p className="text-[0.9rem] text-ink-soft">{MACHINE_NOTE[lang]}</p>}
    </div>
  );
}
