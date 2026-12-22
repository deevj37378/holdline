import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";

export default function CaseNotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-prose px-4 pt-10">
        <h1 className="text-[1.9rem] font-bold">We can&apos;t find that case</h1>
        <p className="mt-2">It may have been deleted, or you may be signed in as someone else.</p>
        <Link href="/cases" className="btn btn-primary mt-6">Go to your cases</Link>
      </main>
    </>
  );
}
