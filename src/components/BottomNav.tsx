"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "./LangProvider";

const ITEMS = [
  { href: "/", label: "Check", match: (p: string) => p === "/" || p.startsWith("/check"), icon: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5.5 12.5L21 21" },
  {
    href: "/people",
    label: "My people",
    match: (p: string) => p.startsWith("/people") || p.startsWith("/cases") || p === "/start",
    icon: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 10c0-3.9 3.1-7 7-7s7 3.1 7 7M17 3.5a4 4 0 0 1 0 7.5M22 21c0-3-1.7-5.5-4.2-6.5",
  },
  { href: "/protect", label: "Protect", match: (p: string) => p.startsWith("/protect"), icon: "M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Zm-3.5 10 2.5 2.5 5-5" },
  { href: "/emergency", label: "Help now", match: (p: string) => p.startsWith("/emergency"), icon: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 5v6m0 4h.01" },
];

/** Four words, always at the bottom, so the main jobs are one tap away. Hidden on links sent to other people. */
export function BottomNav() {
  const path = usePathname() ?? "/";
  const t = useT();
  if (path.startsWith("/s/")) return null;
  return (
    <nav aria-label={t("Main")} className="bottom-nav no-print">
      <ul className="mx-auto grid max-w-3xl grid-cols-4">
        {ITEMS.map((it) => {
          const on = it.match(path);
          return (
            <li key={it.href}>
              <Link href={it.href} aria-current={on ? "page" : undefined} className="bottom-nav-item">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={on ? 2.4 : 1.8} strokeLinecap="round" strokeLinejoin="round">
                  <path d={it.icon} />
                </svg>
                <span>{t(it.label)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
