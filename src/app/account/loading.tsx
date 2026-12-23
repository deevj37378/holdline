/** Shown while a page loads. */
export default function Loading() {
  return (
    <main id="main" className="large-type mx-auto grid max-w-2xl gap-3 px-4 pt-8">
      <p role="status" className="text-ink-soft">
        Loading…
      </p>
    </main>
  );
}
