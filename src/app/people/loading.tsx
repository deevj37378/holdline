import { getT } from "@/lib/i18n/server";

/** Shown while a page loads. Not a <main>: the page's own main replaces it, and two would clash. */
export default async function Loading() {
  const { t } = await getT();
  return (
    <div className="large-type mx-auto grid max-w-2xl gap-3 px-4 pt-8">
      <p role="status" className="text-ink-soft">
        {t("Loading…")}
      </p>
    </div>
  );
}
