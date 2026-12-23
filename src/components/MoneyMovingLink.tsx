import Link from "next/link";

/** Always-visible route to Emergency mode. Works without AI or sign-in. */
export function MoneyMovingLink({ caseId }: { caseId?: string }) {
  const href = caseId ? `/emergency?case=${encodeURIComponent(caseId)}` : "/emergency";
  return (
    <Link
      href={href}
      className="inline-flex min-h-14 items-center gap-2 rounded-full border-2 border-danger bg-danger-bg px-4 font-semibold text-danger no-underline hover:bg-white"
    >
      <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden="true">
        <path d="M10 2 L19 18 H1 Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        <path d="M10 8 V12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <circle cx="10" cy="15" r="1.2" fill="currentColor" />
      </svg>
      Money is moving right now
    </Link>
  );
}
