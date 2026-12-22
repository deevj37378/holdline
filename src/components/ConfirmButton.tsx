"use client";

/** A submit button that asks first. Used for actions that affect someone else (turning off a link, removing a helper). */
export function ConfirmButton({ children, confirm, className = "btn btn-quiet" }: { children: React.ReactNode; confirm: string; className?: string }) {
  return (
    <button
      className={className}
      onClick={(e) => {
        if (!window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
