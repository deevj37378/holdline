import type { Metadata } from "next";
import { peekLink, sharedNotes } from "@/lib/share/repo";
import { LogoMark } from "@/components/Logo";
import { PeopleCheckAnswer } from "./PeopleCheckAnswer";
import { CheckTogether } from "./CheckTogether";
import { JoinCircle } from "./JoinCircle";

// Neutral title: the person's screen may be watched.
export const metadata: Metadata = { title: "A message for you", description: "Open it on your own phone.", openGraph: { title: "HoldLine", description: "Open it on your own phone." }, twitter: { title: "HoldLine", description: "Open it on your own phone." }, robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await peekLink(token);

  return (
    <div className="min-h-dvh bg-bg">
      <header className="border-b border-rule bg-surface">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-3 font-bold">
          <LogoMark className="h-6 w-6" /> HoldLine
        </div>
      </header>
      <main id="main" className="mx-auto max-w-2xl px-4 pb-16 pt-6">
        {!link ? (
          <div className="large-type">
            <h1 className="text-[2rem] font-bold">This link isn&apos;t working</h1>
            <p className="mt-3">It may have expired, or the person who sent it may have turned it off. You can ask them to send a new one.</p>
          </div>
        ) : link.purpose === "people_check" ? (
          link.used ? (
            <Done text="This question has already been answered. Thank you." />
          ) : (
            <PeopleCheckAnswer token={token} asker={link.askerName} recipient={link.recipientName} question={link.question ?? ""} />
          )
        ) : link.purpose === "check_together" ? (
          link.used ? (
            <Done text="This has already been finished. If you'd like to talk, call the person who sent it." />
          ) : (
            <CheckTogether token={token} asker={link.askerName} name={link.recipientName} notes={(await sharedNotes(link.caseId)).map((n) => ({ by: n.authorName, text: n.text }))} />
          )
        ) : link.used ? (
          <Done text="This invitation has already been used. Ask for a new one if you need it." />
        ) : (
          <JoinCircle token={token} asker={link.askerName} />
        )}
      </main>
    </div>
  );
}

function Done({ text }: { text: string }) {
  return <p className="large-type">{text}</p>;
}
