"use client";

/** Last resort if the whole page fails, including the layout. Plain HTML, no error details. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", fontSize: 20, lineHeight: 1.5, padding: 16, background: "#f2f5f8", color: "#14213d" }}>
        <main id="main" style={{ maxWidth: 640, margin: "0 auto" }}>
          <h1 style={{ fontSize: 32 }}>Something went wrong on our side</h1>
          <p>It wasn&apos;t anything you did. Please try again. If money is moving right now, call your bank on the number on the back of your card.</p>
          <button type="button" onClick={() => reset()} style={{ minHeight: 56, padding: "0 24px", fontSize: 20, borderRadius: 28, border: 0, background: "#14213d", color: "white" }}>
            Try again
          </button>
          <p>
            <a href="/emergency" style={{ display: "inline-flex", minHeight: 48, alignItems: "center" }}>Help now</a>
          </p>
        </main>
      </body>
    </html>
  );
}
