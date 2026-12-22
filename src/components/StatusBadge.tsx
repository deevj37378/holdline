import type { ClaimStatus } from "@/lib/checks/status";
import { STATUS_LABEL } from "@/lib/checks/status";

/** Status always shown as word + shape + colour, never colour alone. */
export function StatusBadge({ status }: { status: ClaimStatus }) {
  const cls: Record<ClaimStatus, string> = {
    contradicted: "border-differ bg-differ-bg text-differ",
    supported: "border-ok bg-ok-bg text-ok",
    cannot_confirm: "border-line bg-sunk text-ink-soft",
    not_checked: "border-rule bg-surface text-ink-faint",
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border-2 px-2.5 py-0.5 text-[0.85rem] font-bold ${cls[status]}`}>
      <StatusGlyph status={status} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function StatusGlyph({ status }: { status: ClaimStatus }) {
  const common = { className: "h-4 w-4 shrink-0", viewBox: "0 0 16 16", "aria-hidden": true } as const;
  switch (status) {
    case "contradicted":
      return (
        <svg {...common}>
          <path d="M8 1 V5.5 M8 10.5 V15" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M4.5 7.2 L11.5 5.8 M4.5 10.2 L11.5 8.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "supported":
      return (
        <svg {...common}>
          <path d="M3 8.5 L6.5 12 L13 4.5" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "cannot_confirm":
      return (
        <svg {...common}>
          <path d="M5.5 6 a2.5 2.5 0 1 1 3.5 2.3 c-0.8 0.4 -1 0.9 -1 1.7" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <circle cx="8" cy="13" r="1.1" fill="currentColor" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="5" stroke="currentColor" strokeWidth="1.8" fill="none" />
        </svg>
      );
  }
}
