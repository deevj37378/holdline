import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "How it works",
  description: "Four steps: what you show HoldLine, how it's checked, the answers, and what to do next. And what HoldLine can't do.",
};

const STEPS: { title: string; body: React.ReactNode }[] = [
  {
    title: "You show HoldLine what you've got",
    body: (
      <>
        Paste a message or link, add a screenshot, or answer a few questions about a phone call or a payment you&apos;re about to make. You don&apos;t need an account. The
        message isn&apos;t saved.
      </>
    ),
  },
  {
    title: "Code checks it, and an AI reads it",
    body: (
      <>
        Code looks for requests that banks, the police and companies say they never make, and checks links without opening them: how new the website is, whether it copies a
        real name, and Google&apos;s list of dangerous sites. An AI service that doesn&apos;t keep your message reads who it says it&apos;s from and what it asks you to do.
        Code then finds each of the AI&apos;s quotes in your message, or throws it away.
      </>
    ),
  },
  {
    title: "You get one of three answers",
    body: (
      <>
      <ul className="mt-2 grid gap-2">
        <li>
          <strong>■ Stop.</strong> It asks for something real organisations say they never ask for.
        </li>
        <li>
          <strong>▲ Check first.</strong> There are warning signs. Check another way before you do anything.
        </li>
        <li>
          <strong>● No warning signs found.</strong> We found nothing. That doesn&apos;t mean it&apos;s genuine.
        </li>
      </ul>
      <p className="mt-2">
        <strong>◌ Not finished.</strong> Sometimes part of the check can&apos;t run: the AI is busy or has used its free allowance for the day, or Google&apos;s list doesn&apos;t
        answer. If code found a warning sign anyway, you still get Stop or Check first. If it found nothing, we don&apos;t pretend that&apos;s good news: we say we couldn&apos;t
        finish, list what was and wasn&apos;t checked, and offer to try again or to ask someone you trust. It&apos;s never a verdict, and never comes with a warning we
        can&apos;t give a reason for.
      </p>
      </>
    ),
  },
  {
    title: "Then, if you want, you bring in someone you trust",
    body: (
      <>
        Ask one of <Link href="/people">your people</Link> to look, or ask &ldquo;Is it really you?&rdquo;. If something has already happened, <Link href="/emergency">Help now</Link>{" "}
        takes you through what to do, most urgent first. <Link href="/protect">Protect me</Link> is a short check-up of your phone and accounts.
      </>
    ),
  },
];

export default function HowItWorks() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto grid max-w-2xl gap-6 px-4 pt-8">
        <h1 className="text-[2rem] font-bold leading-tight">How HoldLine works</h1>
        <ol className="grid gap-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card p-5">
              <h2 className="text-[1.4rem] font-bold leading-snug">
                {i + 1}. {s.title}
              </h2>
              <div className="mt-2">{s.body}</div>
            </li>
          ))}
        </ol>
        <section aria-labelledby="cant-h" className="card grid gap-2 border-2 border-ink p-5">
          <h2 id="cant-h" className="text-[1.4rem] font-bold">
            What HoldLine can&apos;t do
          </h2>
          <ul className="grid list-disc gap-2 pl-6">
            <li>It can&apos;t tell you something is genuine. It can only show warning signs it found.</li>
            <li>It can&apos;t stop or get back a payment. Only your bank can.</li>
            <li>It can&apos;t see your bank, your money or your phone, and never asks to.</li>
            <li>It can miss new tricks, and the AI can misread a message. That&apos;s why code makes every decision and every reason shows the exact words.</li>
            <li>It isn&apos;t legal, medical or financial advice. If anyone is in danger, call your local emergency number.</li>
          </ul>
          <p>
            <Link href="/evidence">How well does it work?</Link> shows our test results, including the mistakes.
          </p>
        </section>
        <Link href="/" className="btn btn-primary btn-big justify-self-start">
          Check something now
        </Link>
      </main>
      <SiteFooter />
    </>
  );
}
