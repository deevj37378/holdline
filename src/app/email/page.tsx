import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { GuestButton } from "@/components/AuthForms";
import { LocalTime } from "@/components/LocalTime";
import { HEADINGS, type Result } from "@/lib/check/decide";
import { emailForwardingOn, myAddress, PER_PERSON_PER_DAY } from "@/lib/email/inbound";
import { AddressBox, MeantQuestion, RemoveResult } from "./EmailParts";

export const metadata: Metadata = { title: "Forward an email", robots: { index: false } };
export const dynamic = "force-dynamic";

const LOOK: Record<string, string> = { stop: "border-danger", check_first: "border-differ", nothing_found: "border-line", incomplete: "border-dashed border-line" };

/** "Forward an email": a private address, and the results of what was forwarded to it. Hidden unless Resend is set up. */
export default async function EmailPage() {
  if (!emailForwardingOn()) notFound();
  const s = await getSession().catch(() => null);
  const h2 = "text-[1.4rem] font-bold";
  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto grid min-w-0 max-w-2xl gap-8 px-4 pt-6 [overflow-wrap:anywhere]">
        <section className="grid gap-3">
          <h1 className="text-[2rem] font-bold">Forward an email</h1>
          <p className="text-ink-soft">
            Not sure about an email? Forward it to your own HoldLine address. We check it the same way as a pasted message, and the result appears here. If you&apos;ve turned
            on alerts, your phone tells you when it&apos;s ready.
          </p>
        </section>
        {!s ? (
          <section className="grid gap-3">
            <p>Your address is private to you, so you need to be signed in on this device first. No email or password needed.</p>
            <GuestButton next="/email" />
          </section>
        ) : (
          <Signed userId={s.user.id} h2={h2} />
        )}
      </main>
      <SiteFooter />
    </>
  );
}

async function Signed({ userId, h2 }: { userId: string; h2: string }) {
  const address = await myAddress(userId);
  const results = await db.select().from(schema.emailCheck).where(eq(schema.emailCheck.userId, userId)).orderBy(desc(schema.emailCheck.createdAt)).limit(20);
  return (
    <>
      <section aria-labelledby="addr-h" className="grid gap-3">
        <h2 id="addr-h" className={h2}>Your address</h2>
        <AddressBox address={address} />
        <ul className="grid list-disc gap-1 pl-6 text-ink-soft">
          <li>In your email app, choose Forward, and send it to this address. You don&apos;t need to write anything.</li>
          <li>Keep the address to yourself. Anyone who has it could send things here. If that happens, get a new address.</li>
          <li>Up to {PER_PERSON_PER_DAY} emails a day.</li>
          <li>We keep only the result below, never the email. Our email service, Resend, keeps received emails for 30 days and doesn&apos;t let us delete them sooner.</li>
        </ul>
      </section>
      <section aria-labelledby="res-h" className="grid gap-3" aria-live="polite">
        <h2 id="res-h" className={h2}>What you forwarded</h2>
        {results.length ? (
          <ul className="grid gap-4">
            {results.map((r) => (
              <li key={r.id} className={`card grid gap-2 border-2 p-4 ${LOOK[r.result] ?? "border-line"}`}>
                <p className="text-ink-soft">
                  <LocalTime iso={r.createdAt.toISOString()} />
                </p>
                <p className="text-[1.2rem] font-bold">{HEADINGS[r.result as Result] ?? r.result}</p>
                {r.reasons.length > 0 && (
                  <ul className="grid list-disc gap-1 pl-6">
                    {r.reasons.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                )}
                {r.paymentAlert && <MeantQuestion id={r.id} meant={r.meant} />}
                <div>
                  <RemoveResult id={r.id} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p>Nothing yet. After you forward an email, it usually appears here within a minute. Reload this page to see it.</p>
        )}
      </section>
    </>
  );
}
