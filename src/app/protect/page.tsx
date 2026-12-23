import type { Metadata } from "next";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { PasswordCheck } from "./PasswordCheck";
import { ProtectFlow } from "./ProtectFlow";
import { getSession } from "@/lib/auth";
import { getProtect } from "@/lib/protect/repo";
import { askPeopleFor } from "@/lib/people/repo";

export const metadata: Metadata = { title: "Protect" };

export default async function ProtectPage() {
  const s = await getSession().catch(() => null);
  // Anyone with a session (a guest device too) can keep progress on their account.
  const signedIn = s?.user.id;
  const saved = signedIn ? await getProtect(signedIn).catch(() => null) : null;
  const account = signedIn
    ? { progress: saved?.progress ?? null, shared: saved?.shared ?? false, checkIn: saved?.checkIn ?? false, hasPeople: (await askPeopleFor(signedIn)).length > 0 }
    : null;
  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto grid max-w-2xl gap-6 px-4 pt-8">
        <h1 className="text-[2rem] font-bold leading-tight">Protect me</h1>
        <ProtectFlow account={account} />
        <section aria-labelledby="pw-h" className="card grid gap-4 p-5">
          <h2 id="pw-h" className="text-[1.5rem] font-bold">Has this password leaked?</h2>
          <p className="text-ink-soft">
            Your password stays on this device. We turn it into a code here and send only the first 5 characters of that code to the free
            Pwned Passwords service, which can&apos;t work out the password from it. Nothing is saved.
          </p>
          <PasswordCheck />
          <p className="text-[1rem] text-ink-faint">
            Breach list from{" "}
            <a href="https://haveibeenpwned.com/Passwords" target="_blank" rel="noopener noreferrer">
              Pwned Passwords
            </a>{" "}
            by Have I Been Pwned.
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
