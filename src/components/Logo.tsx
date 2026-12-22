/** The hold line: one steady line with two points held on it. */
export function LogoMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <path d="M16 3 V29" stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="16" cy="11" r="4.2" fill="var(--bg)" stroke="currentColor" strokeWidth="2.6" />
      <circle cx="16" cy="22" r="4.2" fill="currentColor" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 font-bold text-[1.15rem] tracking-tight text-ink">
      <LogoMark />
      HoldLine
    </span>
  );
}
