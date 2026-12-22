import type { Metadata } from "next";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";

export const metadata: Metadata = { title: "Privacy" };

const RETENTION_URL = "https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data";

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto grid max-w-prose gap-6 px-4 pb-10 pt-8">
        <h1 className="text-[1.9rem] font-bold">Privacy</h1>
        <p>
          HoldLine holds sensitive things: what someone you love was told, payments, names. Here is exactly what happens to
          them. Last updated 22 December 2026.
        </p>

        <section>
          <h2 className="text-[1.3rem] font-bold">What we store</h2>
          <ul className="mt-2 grid list-disc gap-1 pl-6">
            <li>Your account: email and a hashed password, or a guest session with no email.</li>
            <li>Each case you create: the text you write or paste, the claims, payments and people you save, the checks we ran, notes, and a log of who did what.</li>
            <li>Practice conversations you have in &quot;Practise the talk&quot;.</li>
            <li>Counters used to limit abuse and AI spending (no case content).</li>
          </ul>
        </section>

        <section>
          <h2 className="text-[1.3rem] font-bold">What we never store</h2>
          <ul className="mt-2 grid list-disc gap-1 pl-6">
            <li>Screenshots. They are read once in memory to draft your case, then discarded.</li>
            <li>Anything you enter in Emergency mode. It runs in your browser.</li>
            <li>Bank logins, balances or locations. HoldLine never asks for them and can&apos;t see or move anyone&apos;s money.</li>
          </ul>
        </section>

        <section>
          <h2 className="text-[1.3rem] font-bold">How long</h2>
          <p className="mt-2">
            You can delete a case at any time from the case page; everything in it is deleted straight away. Cases are also
            deleted automatically 90 days after their last activity.
          </p>
        </section>

        <section>
          <h2 className="text-[1.3rem] font-bold">The AI provider</h2>
          <p className="mt-2">
            HoldLine uses Claude, made by Anthropic, to draft cases from your text and screenshots and to play the person in
            practice conversations. When you use those features, the text (and screenshots) are sent to Anthropic&apos;s API.
          </p>
          <p className="mt-2">
            Anthropic says that for API users it deletes inputs and outputs within 30 days, except where longer retention is
            needed to enforce its Usage Policy (up to 2 years), where the law requires it, or where other terms have been
            agreed. Read Anthropic&apos;s page:{" "}
            <a href={RETENTION_URL} target="_blank" rel="noopener noreferrer">
              How long do you store my organization&apos;s data?
            </a>{" "}
            (checked 22 December 2026).
          </p>
          <p className="mt-2">You can use every part of HoldLine without the AI by choosing to fill things in yourself.</p>
        </section>

        <section>
          <h2 className="text-[1.3rem] font-bold">Website checks</h2>
          <p className="mt-2">
            We never open a suspicious link. To check how old a web address is, we send only the address&apos;s domain name
            (for example <span className="font-mono">example[.]com</span>) to the public domain registry service rdap.org and
            the registry it points to. Nothing else about your case is sent.
          </p>
        </section>

        <section>
          <h2 className="text-[1.3rem] font-bold">Who can see a case</h2>
          <p className="mt-2">
            Only people you invite. Links you send to other people show only what that link is for (for example one question),
            never the case. The person you&apos;re worried about never sees private notes.
          </p>
        </section>

        <section>
          <h2 className="text-[1.3rem] font-bold">Where it&apos;s kept</h2>
          <p className="mt-2">The app runs on Vercel and the database on Neon (Postgres). We don&apos;t sell data, show ads or use tracking scripts.</p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
