"use client";

import Link from "next/link";

/** Shown when a page fails. Never shows the error itself: it could contain what someone pasted. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="large-type mx-auto grid max-w-2xl gap-5 px-4 pt-8">
      <h1 className="text-[2rem] font-bold leading-tight">Something went wrong on our side</h1>
      <p>It wasn&apos;t anything you did. Please try again. If money is moving right now, don&apos;t wait for HoldLine: call your bank on the number on the back of your card.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary btn-big" onClick={() => reset()}>
          Try again
        </button>
        <Link href="/emergency" className="btn btn-quiet btn-big">
          Help now
        </Link>
      </div>
    </main>
  );
}
