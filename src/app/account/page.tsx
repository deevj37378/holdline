import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { accountOverview } from "@/lib/account";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { EmailAuthForm, SignOutButton } from "@/components/AuthForms";
import { DeleteAccount, SignOutEverywhere } from "./AccountActions";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

const KIND: Record<string, string> = { message: "A message", call: "A phone call", payment: "A payment" };
const RESULT: Record<string, string> = { stop: "Stop", check_first: "Check first", nothing_found: "No warning signs found" };
const when = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";

export default async function AccountPage() {
  const s = await getSession();
  if (!s) redirect("/start");
  const isGuest = Boolean((s.user as { isAnonymous?: boolean | null }).isAnonymous);
  const o = await accountOverview(s.user.id, s.session.id);
  const owned = await db.select({ id: schema.caseMember.caseId }).from(schema.caseMember).where(and(eq(schema.caseMember.userId, s.user.id), eq(schema.caseMember.role, "owner")));
  const h2 = "text-[1.4rem] font-bold";
  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto grid min-w-0 max-w-2xl gap-8 px-4 pt-6 [overflow-wrap:anywhere]">
        <section className="grid gap-3">
          <h1 className="text-[2rem] font-bold">Your account</h1>
          {isGuest ? (
            <>
              <p className="text-ink-soft">You&apos;re using HoldLine on this device without an email. Add one to use it on other devices too. Everything stays.</p>
              <EmailAuthForm mode="sign-up" next="/account" />
            </>
          ) : (
            <p>Signed in as {s.user.email}.</p>
          )}
        </section>

        <section aria-labelledby="hist-h" className="grid gap-3">
          <h2 id="hist-h" className={h2}>Your checks</h2>
          <p className="text-ink-soft">The date, the kind and the result. The messages themselves are never kept.</p>
          {o.history.length ? (
            <ul className="grid gap-1">
              {o.history.map((x, i) => (
                <li key={i}>
                  {when(x.at)}: {KIND[x.kind] ?? "A check"}: <strong>{RESULT[x.result] ?? x.result}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p>No checks yet.</p>
          )}
        </section>

        <section aria-labelledby="who-h" className="grid gap-3">
          <h2 id="who-h" className={h2}>Who can see what</h2>
          <ul className="grid list-disc gap-2 pl-6">
            {o.trusted.length ? (
              o.trusted.map((p) => (
                <li key={p.name}>
                  {p.name} sees a check only when you ask them.{p.alertOnStop ? " They're also told when a check says Stop (not what it was)." : ""}
                </li>
              ))
            ) : (
              <li>Nobody sees your checks. You can add people you trust on <Link href="/people">My people</Link>.</li>
            )}
            {o.helping.length > 0 && <li>You help {o.helping.map((p) => p.name).join(", ")}. You see only what they choose to send you.</li>}
            <li>Your check-up progress: {o.protectShared ? "your people can see how many jobs are done (the number only)." : "only you."}</li>
            <li>Nobody at HoldLine reads your messages. Checks are run by code, and some by an AI service that doesn&apos;t keep them. <Link href="/privacy">Privacy</Link></li>
          </ul>
        </section>

        <section aria-labelledby="dev-h" className="grid gap-3">
          <h2 id="dev-h" className={h2}>Signed-in devices</h2>
          <ul className="grid gap-1">
            {o.sessions.map((d, i) => (
              <li key={i}>
                {d.name}, last used {when(d.at)}
                {d.current ? " (this one)" : ""}
              </li>
            ))}
          </ul>
          <p className="text-ink-soft">Alerts are on for {o.alertDevices === 1 ? "1 device" : `${o.alertDevices} devices`}.</p>
          <SignOutEverywhere />
        </section>

        <section aria-labelledby="dl-h" className="grid gap-3">
          <h2 id="dl-h" className={h2}>Download my data</h2>
          <p className="text-ink-soft">A file with everything HoldLine holds about you: your checks, people, asks and answers, check-up, reminders and cases.</p>
          <a href="/account/download" className="btn btn-quiet btn-big justify-self-start" download>
            Download my data
          </a>
        </section>

        <section aria-labelledby="del-h" className="grid gap-3">
          <h2 id="del-h" className={h2}>Delete my account</h2>
          <DeleteAccount cases={owned.length} people={o.trusted.length + o.helping.length} />
        </section>

        <SignOutButton />
      </main>
      <SiteFooter />
    </>
  );
}
