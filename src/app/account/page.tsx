import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { EmailAuthForm, SignOutButton } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
  const s = await getSession();
  if (!s) redirect("/start");
  const isGuest = Boolean((s.user as { isAnonymous?: boolean | null }).isAnonymous);
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-md px-4 pt-8">
        <h1 className="text-[1.9rem] font-bold">Your account</h1>
        {isGuest ? (
          <>
            <p className="mt-2 text-ink-soft">
              You&apos;re using HoldLine as a guest. Add an email and password to keep your cases on any device. Everything you
              have already added stays.
            </p>
            <div className="mt-6">
              <EmailAuthForm mode="sign-up" next="/cases" />
            </div>
          </>
        ) : (
          <p className="mt-2">Signed in as {s.user.email}.</p>
        )}
        <div className="mt-8">
          <SignOutButton />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
