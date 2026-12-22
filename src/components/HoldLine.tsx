/**
 * The hold line: one continuous vertical line with events sitting on it.
 * A `break` item draws a visible gap in the line, used where two accounts differ.
 */
export function HoldLine({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <ol className="relative grid gap-0" aria-label={label}>
      {children}
    </ol>
  );
}

type Node = "said" | "payment" | "event" | "planned" | "differ";

export function HoldLineItem({
  node = "said",
  broken = false,
  children,
}: {
  node?: Node;
  /** Draws the line broken above this item. */
  broken?: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="relative grid grid-cols-[2.25rem_1fr] gap-x-2 pb-6 last:pb-0 sm:grid-cols-[3rem_1fr]">
      {/* line segment */}
      <span aria-hidden="true" className="absolute bottom-0 left-[1.125rem] top-0 w-[3px] -translate-x-1/2 sm:left-6">
        {broken ? (
          <>
            <span className="absolute left-0 top-0 h-3 w-full bg-line" />
            <span className="absolute left-1/2 top-4 h-[3px] w-4 -translate-x-1/2 rotate-[-20deg] bg-differ" />
            <span className="absolute left-1/2 top-6 h-[3px] w-4 -translate-x-1/2 rotate-[-20deg] bg-differ" />
            <span className="absolute bottom-0 left-0 top-8 w-full bg-line" />
          </>
        ) : (
          <span className="absolute inset-0 bg-line" />
        )}
      </span>
      <span aria-hidden="true" className="relative z-10 mt-1 flex justify-center">
        <NodeGlyph node={node} />
      </span>
      <div className="min-w-0">{children}</div>
    </li>
  );
}

function NodeGlyph({ node }: { node: Node }) {
  switch (node) {
    case "payment":
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6">
          <rect x="3" y="3" width="18" height="18" rx="4" fill="var(--ink)" />
          <path d="M12 7 V17 M9 10 h4.5 a1.8 1.8 0 0 1 0 3.6 h-3 a1.8 1.8 0 0 0 0 3.6 H15" stroke="#fff" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </svg>
      );
    case "planned":
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6">
          <rect x="3" y="3" width="18" height="18" rx="4" fill="var(--bg)" stroke="var(--ink)" strokeWidth="2.2" strokeDasharray="4 3" />
        </svg>
      );
    case "event":
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6">
          <circle cx="12" cy="12" r="6" fill="var(--bg)" stroke="var(--ink)" strokeWidth="2.5" />
        </svg>
      );
    case "differ":
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6">
          <path d="M12 3 L21 12 L12 21 L3 12 Z" fill="var(--differ-bg)" stroke="var(--differ)" strokeWidth="2.2" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6">
          <circle cx="12" cy="12" r="7" fill="var(--ink)" />
        </svg>
      );
  }
}
