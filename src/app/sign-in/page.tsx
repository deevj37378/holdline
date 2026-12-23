import type { Metadata } from "next";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { EmailAuthForm, PasskeySignIn } from "@/components/AuthForms";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto max-w-md px-4 pt-8">
        <h1 className="mb-6 text-[1.9rem] font-bold">Sign in</h1>
        <div className="grid gap-6">
          <PasskeySignIn />
          <p className="text-ink-soft">Or with your email and password:</p>
          <EmailAuthForm mode="sign-in" />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
