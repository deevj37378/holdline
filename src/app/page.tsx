import { emailForwardingOn } from "@/lib/email/inbound";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { getSession } from "@/lib/auth";
import { askPeopleFor } from "@/lib/people/repo";
import { Checker } from "./check/Checker";

/** The home page is the checker. No sign-up, nothing in front of it. */
export default async function Home({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const deleted = (await searchParams).deleted === "1";
  const people = await askPeopleFor((await getSession().catch(() => null))?.user.id);
  return (
    <>
      <SiteHeader translated />
      <main id="main" className="large-type mx-auto max-w-2xl px-4 pt-4">
        {deleted && (
          <p role="status" className="card mb-4 p-4">
            Your account and everything in it has been deleted.
          </p>
        )}
        <Checker people={people} emailOn={emailForwardingOn()} />
      </main>
      <SiteFooter />
    </>
  );
}
