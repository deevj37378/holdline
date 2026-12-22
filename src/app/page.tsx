import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { LogoMark } from "@/components/Logo";
import { SampleButton } from "@/components/SampleButton";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto max-w-5xl px-4 pt-10 sm:pt-16">
        <section className="max-w-2xl">
          <LogoMark className="h-12 w-12 text-ink" />
          <h1 className="mt-4 text-[2.2rem] font-bold leading-[1.15] sm:text-[2.8rem]">
            Get through to someone you love who is being scammed and won&apos;t believe it.
          </h1>
          <p className="mt-4 text-[1.15rem] text-ink-soft">
            Gather what they&apos;ve been told, see which parts can be checked, decide who should talk to them, and practise
            that conversation before you have it.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link href="/start" className="btn btn-accent text-[1.1rem]">
              Start with what&apos;s happening
            </Link>
            <SampleButton />
          </div>
          <p className="mt-3 text-[0.95rem] text-ink-soft">The sample is a made-up family, Margaret and her daughter Anna, with a fictional bank. You get your own copy to try everything on.</p>
        </section>

        <section className="mt-16 grid gap-4 sm:grid-cols-3" aria-label="What HoldLine does">
          {[
            ["Put the story in one place", "Messages, screenshots and what they told you, on one timeline. You check and edit everything."],
            ["See what doesn't fit", "Some claims can be checked: a website's age, what real banks say they never do, what someone else says happened."],
            ["Practise the talk", "Rehearse with an AI playing your person, based on the case. See which of your words opened the conversation and which closed it."],
          ].map(([t, d]) => (
            <div key={t} className="card p-5">
              <h2 className="text-[1.15rem] font-bold">{t}</h2>
              <p className="mt-2 text-ink-soft">{d}</p>
            </div>
          ))}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
