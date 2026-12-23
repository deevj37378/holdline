import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto grid max-w-2xl gap-5 px-4 pt-8">
        <h1 className="text-[2rem] font-bold leading-tight">We can&apos;t find that page</h1>
        <p>The address may be mistyped, or the page may have been removed. If someone sent you this link, it may have expired.</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/" className="btn btn-primary btn-big">
            Check a message
          </Link>
          <Link href="/emergency" className="btn btn-quiet btn-big">
            Something has already happened
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
