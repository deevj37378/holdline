import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { GuestButton } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Start" };

export default async function StartPage() {
  const s = await getSession();
  if (s) redirect("/cases/new");
  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto max-w-2xl px-4 pt-8">
        <h1 className="text-[1.9rem] font-bold">Start a case</h1>
        <p className="mt-2 text-ink-soft">
          You can start straight away without an account. If you want to come back on another device, or invite family, you
          can add an email and password later and keep everything.
        </p>
        <div className="mt-6 grid gap-4">
          <GuestButton next="/cases/new" />
          <p>
            Already have an account? <Link href="/sign-in">Sign in</Link>
          </p>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
