import type { Metadata } from "next";
import Link from "next/link";
import { configuredProviders } from "@/lib/ai/config";
import { mayReceivePrivate, PROVIDER_TERMS } from "@/lib/ai/policy";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  // Exactly the providers that may read a person's own messages, in the order they're tried.
  const used = configuredProviders().filter((p) => mayReceivePrivate(p));
  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto grid max-w-prose gap-6 px-4 pb-10 pt-8">
        <h1 className="text-[1.9rem] font-bold">Privacy</h1>
        <p>
          HoldLine holds sensitive things: what someone you love was told, payments, names. Here is exactly what happens to
          them. Last updated 24 December 2026.
        </p>

        <section>
          <h2 className="text-[1.3rem] font-bold">What we store</h2>
          <ul className="mt-2 grid list-disc gap-1 pl-6">
            <li>Your account: your name, and an email and hashed password or passkey, or a guest session with no email. Which devices are signed in (for example &ldquo;iPhone · Safari&rdquo;).</li>
            <li>A list of your checks: the date, what kind (a message, a call, a payment) and the result. Never the message itself.</li>
            <li>My people: the names you and they gave, who has confirmed, and whether you chose to tell them about Stop results.</li>
            <li>When you ask someone to look: what you chose to send them, sealed, for 30 days. Then it&apos;s deleted.</li>
            <li>Protect me, if you&apos;re signed in: which jobs you&apos;ve done, and whether you chose to share the count or get a 3-month reminder.</li>
            <li>Reminders you set: only the time. Deleted a day after they&apos;re sent.</li>
            <li>An address for each phone where you turned alerts on, so alerts can reach it.</li>
            <li>Each case you create: the text you write or paste, the claims, payments and people you save, the checks we ran, notes, and a log of who did what.</li>
            <li>Counters that limit abuse and AI use. They hold a scrambled (keyed hash) form of your internet address or account, never the address itself or any message, and stop counting after two hours. The daily clean-up then deletes them.</li>
          </ul>
        </section>

        <section>
          <h2 className="text-[1.3rem] font-bold">What we never store</h2>
          <ul className="mt-2 grid list-disc gap-1 pl-6">
            <li>
              What you check on the home page. The text and pictures are held in memory while the check runs, then dropped. We keep only a count of checks for rate limits, with
              no content, and our logs record the result and how long it took, never the message.
            </li>
            <li>Screenshots. If the AI reads one, it&apos;s held in memory once, then discarded.</li>
            <li>Passwords you check on the Protect page. They never leave your device; only 5 characters of a code made from them are sent.</li>
            <li>What you choose on Help now. It stays on your phone (and works without internet). &ldquo;Start again&rdquo; clears it.</li>
            <li>Your answers on Pause before you pay. They&apos;re checked and dropped; only the date, &ldquo;a payment&rdquo; and the result go in your list.</li>
            <li>Something you share to HoldLine from another app. Your phone holds it until the Check page opens, then deletes it. It reaches us only if you press Check.</li>
            <li>Bank logins, balances or locations. HoldLine never asks for them and can&apos;t see or move anyone&apos;s money.</li>
          </ul>
        </section>

        <section>
          <h2 className="text-[1.3rem] font-bold">How it&apos;s protected</h2>
          <p className="mt-2">
            Case content and the things you send your people are sealed (encrypted with AES-256-GCM) before they&apos;re saved. The key is kept apart from the database, so the
            database alone can&apos;t be read. Names on My people and your list of checks are not sealed, because alerts need the names.
          </p>
        </section>

        <section>
          <h2 className="text-[1.3rem] font-bold">What shows on a lock screen</h2>
          <p className="mt-2">
            Alerts show only fixed words and a name, for example &ldquo;Your reminder: have another look before you pay.&rdquo; or &ldquo;[their name] would like you to look at
            something&rdquo;. Never a message, an amount, who to pay, or a result. Anyone who can see your lock screen can still see that an alert came from HoldLine.
          </p>
        </section>

        <section>
          <h2 className="text-[1.3rem] font-bold">Background jobs</h2>
          <p className="mt-2">
            To ask the next person after 10 minutes, or send a reminder later, HoldLine puts a note in a queue (Vercel Queues). The note holds only a random number, never a
            name or message.
          </p>
        </section>

        <section>
          <h2 className="text-[1.3rem] font-bold">Email</h2>
          <p className="mt-2">
            If you choose <a href="/email">Forward an email</a>, you get a private random address. An email you forward there is received by our email service, Resend, which
            tells HoldLine it has arrived. HoldLine then fetches it, checks it the same way as a pasted message, and keeps only the result: the date, the answer, and our own
            words for each reason. Not the email, its subject or who sent it. If it looks like a payment alert, your answer to &ldquo;Did you mean to make this payment?&rdquo; is
            kept with the result.
          </p>
          <p className="mt-2">
            Resend keeps email data for 30 days (&ldquo;Resend retains email data for 30 days across all plans&rdquo;, Resend&apos;s{" "}
            <a href="https://resend.com/docs/knowledge-base/account-quotas-and-limits" target="_blank" rel="noopener noreferrer">
              account quotas and limits
            </a>
            , checked 24 December 2026). Resend has no way for us to delete a received email sooner, so it stays there for those 30 days. HoldLine never replies by email: the
            result appears only on your Forward an email page, and as an alert on your phone if you turned alerts on. The alert says only that the email has been checked.
          </p>
          <p className="mt-2">
            Anyone who learns your address could send things to it, so keep it to yourself, and get a new one if you need to: the old one stops working at once. Up to 10 a day
            per person.
          </p>
        </section>

        <section>
          <h2 className="text-[1.3rem] font-bold">How long</h2>
          <p className="mt-2">
            You can delete a case at any time from the case page; everything in it is deleted straight away. Cases are also
            deleted automatically 90 days after their last activity. Ended connections and old invitations are deleted after 90 days.
          </p>
          <p className="mt-2">
            On <Link href="/account">Your account</Link> you can see everything above, download it, sign out on every device, and delete your account and all of it.
          </p>
        </section>

        <section>
          <h2 className="text-[1.3rem] font-bold">The AI provider</h2>
          {used.length === 0 ? (
            <p className="mt-2">Right now no AI is connected, so nothing you write is sent to one. Every check that runs in code still works.</p>
          ) : (
            <>
              <p className="mt-2">
                To read messages and screenshots, HoldLine uses {used.length === 1 ? "this service" : "these services, in this order (the next is used only if one is busy or out of its free allowance)"}.
                HoldLine sends your text only to services whose terms say they don&apos;t train AI on it. How long each keeps it differs, as their terms say:
              </p>
              <ul className="mt-2 grid list-disc gap-2 pl-6">
                {used.map((p) => (
                  <li key={p}>
                    <span className="font-semibold">{PROVIDER_TERMS[p].name}.</span> {PROVIDER_TERMS[p].summary}{" "}
                    <a href={PROVIDER_TERMS[p].url} target="_blank" rel="noopener noreferrer">
                      Their terms
                    </a>{" "}
                    (read {PROVIDER_TERMS[p].readOn}).
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-2">
            HoldLine never sends your own messages to Google&apos;s free Gemini service, because Google may use what is sent there and people may read it. That is enforced in code
            (<span className="font-mono">src/lib/ai/policy.ts</span>), and tested. Groq is used only after Zero Data Retention has been switched on.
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
          <p className="mt-2">
            To look a link up in Google Safe Browsing&apos;s list of dangerous sites, we turn the address into codes (SHA-256 hashes) and send Google only the first 4 bytes of each code,
            never the address itself. Google sends back the full codes for any listed sites that start the same way, and we compare them here. Google&apos;s Safe Browsing
            service is free for non-commercial use.
          </p>
        </section>

        <section>
          <h2 className="text-[1.3rem] font-bold">Who can see a case</h2>
          <p className="mt-2">
            Only people you invite. Links you send to other people show only what that link is for (for example one question),
            never the case. The person you&apos;re worried about never sees private notes.
          </p>
          <p className="mt-2">
            Your people never see your checks unless you send one, or you switch on &ldquo;Tell them when a check says Stop&rdquo; (then they see only that you&apos;d like them to
            look, and the day). Nobody sees your location, money, or whether you read something. You can remove anyone at any time.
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
