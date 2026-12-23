import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { getSession } from "@/lib/auth";
import { askPeopleFor } from "@/lib/people/repo";
import { Checker } from "./check/Checker";

/** The home page is the checker. No sign-up, nothing in front of it. */
export default async function Home() {
  const people = await askPeopleFor((await getSession().catch(() => null))?.user.id);
  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto max-w-2xl px-4 pt-6">
        <p className="mb-4 text-[1.1rem] text-ink-soft">Before you click, pay or reply, check with HoldLine.</p>
        <Checker people={people} />
      </main>
      <SiteFooter />
    </>
  );
}
