import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto grid max-w-2xl gap-6 px-4 pt-8">
        <h1 className="text-[2.1rem] font-bold leading-tight">Before you click, pay or reply, check with HoldLine.</h1>
        <ul className="grid gap-3">
          {[
            { href: "/emergency", title: "Something has already happened", text: "Clear steps, in order, for your country. No sign-up." },
            { href: "/protect", title: "Protect your accounts", text: "Check whether a password has leaked." },
            { href: "/people", title: "Helping someone who won't believe it", text: "Gather the story, check it, and plan the conversation." },
          ].map((x) => (
            <li key={x.href}>
              <Link href={x.href} className="card block p-5 no-underline hover:border-line">
                <span className="text-[1.4rem] font-bold">{x.title} →</span>
                <span className="mt-1 block text-ink-soft">{x.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </>
  );
}
