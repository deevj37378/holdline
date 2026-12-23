import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { peekInvite, pendingCodesFor } from "@/lib/people/repo";
import { ShowCode } from "./AcceptInvite";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { AcceptInvite } from "./AcceptInvite";

export const metadata: Metadata = { title: "An invitation", description: "Open it on your own phone.", openGraph: { title: "HoldLine", description: "Open it on your own phone." }, twitter: { title: "HoldLine", description: "Open it on your own phone." }, robots: { index: false, follow: false }, referrer: "no-referrer" };

const PROBLEM: Record<string, string> = {
  used: "This link has already been used. If you didn't accept it yourself, tell the person who sent it and ask for a new one.",
  expired: "This link has expired. Ask the person who sent it for a new one.",
  revoked: "This link was turned off by the person who made it.",
  missing: "This link isn't complete or doesn't exist. Ask the person who sent it for a new one.",
};

/** Opening this page changes nothing. Only pressing Accept does. */
export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [peek, s] = await Promise.all([peekInvite(token), getSession().catch(() => null)]);
  // The person who just accepted this link: show what happens next instead of "used".
  const mine = peek.state === "used" && s && peek.usedBy === s.user.id ? peek : null;
  const codes = mine && mine.kind !== "holder_invite" ? await pendingCodesFor(s!.user.id) : [];
  const code = !mine ? null : mine.kind === "contact_invite" ? (codes.find((c) => c.holderId === mine.createdBy)?.code ?? null) : (codes.find((c) => c.holderId === s!.user.id)?.code ?? null);

  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto grid max-w-2xl gap-6 px-4 pt-8">
        {mine ? (
          <>
            <h1 className="text-[2rem] font-bold leading-tight">You accepted</h1>
            {code ? (
              <ShowCode code={code} />
            ) : (
              <Link href="/people?joined=1" className="btn btn-primary btn-big justify-self-start">
                Go to My people
              </Link>
            )}
          </>
        ) : peek.state !== "ok" ? (
          <>
            <h1 className="text-[2rem] font-bold leading-tight">This link doesn&apos;t work</h1>
            <p>{PROBLEM[peek.state]}</p>
            <Link href="/" className="btn btn-quiet btn-big justify-self-start">
              Go to HoldLine
            </Link>
          </>
        ) : s?.user.id === peek.createdBy ? (
          <>
            <h1 className="text-[2rem] font-bold leading-tight">This link is for {peek.toName}</h1>
            <p>You made it. Send it to {peek.toName}; it has to be accepted on their phone, not yours.</p>
          </>
        ) : peek.kind === "lost_access" ? (
          <>
            <h1 className="text-[2rem] font-bold leading-tight">{peek.fromName} is helping you get back into HoldLine</h1>
            <p>
              This starts a new, empty HoldLine on this phone, connected to {peek.fromName}. Your old account isn&apos;t opened, moved or deleted, and {peek.fromName}{" "}
              can&apos;t get into it. You can add your other people again afterwards.
            </p>
            <p className="card border-2 border-accent p-4">
              Only accept if {peek.fromName} told you about this themselves. After you accept, {peek.fromName} will call you and ask for a code on your screen.
            </p>
            <Terms who={peek.fromName} youAre="holder" />
            <AcceptInvite token={token} label={`Accept: start again with ${peek.fromName}`} signedIn={Boolean(s)} />
          </>
        ) : peek.kind === "contact_invite" ? (
          <>
            <h1 className="text-[2rem] font-bold leading-tight">{peek.fromName} would like you to be one of their trusted people</h1>
            <p>When {peek.fromName} isn&apos;t sure about a message, call or payment, they can ask you with one tap. You answer &ldquo;Looks fine to me&rdquo;, &ldquo;Don&apos;t do it&rdquo; or &ldquo;I&apos;ll call you&rdquo;.</p>
            <Terms who={peek.fromName} youAre="contact" />
            <AcceptInvite token={token} label={`Accept: I'll help ${peek.fromName}`} signedIn={Boolean(s)} />
          </>
        ) : (
          <>
            <h1 className="text-[2rem] font-bold leading-tight">{peek.fromName} would like to be one of your trusted people</h1>
            <p>
              Then, when you&apos;re not sure about a message, call or payment, you can ask {peek.fromName} with one tap. Nothing is shared unless you choose to send it.
            </p>
            <p className="card border-2 border-accent p-4">
              Only accept if you know {peek.fromName} and they told you about this themselves, face to face or on a call you made. Someone you don&apos;t know may pretend to be
              family.
            </p>
            <Terms who={peek.fromName} youAre="holder" />
            <AcceptInvite token={token} label={`Accept: add ${peek.fromName}`} signedIn={Boolean(s)} />
            <p className="text-ink-soft">If you don&apos;t want this, just close this page. Nothing happens unless you press Accept.</p>
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

function Terms({ who, youAre }: { who: string; youAre: "holder" | "contact" }) {
  const sees =
    youAre === "holder"
      ? ["Only a check you choose to send them, and the reasons", "“Is it really you?” when you ask it", "Only if you turn it on: that a check said Stop, not what it said"]
      : [`Only a check ${who} chooses to send you, and the reasons`, `“Is it really you?” when ${who} asks it`, `Only if ${who} turns it on: that a check said Stop, not what it said`];
  return (
    <div className="card grid gap-3 p-5">
      <p className="font-bold">{youAre === "holder" ? `What ${who} will see` : "What you'll see"}</p>
      <ul className="grid list-disc gap-1 pl-6">
        {sees.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      <p className="font-bold">{youAre === "holder" ? `What ${who} will never see` : "What you'll never see"}</p>
      <ul className="grid list-disc gap-1 pl-6">
        <li>Other checks or messages</li>
        <li>Location, bank, money or accounts</li>
        <li>Whether anything has been read</li>
      </ul>
      <p>{youAre === "holder" ? `You can remove ${who} at any time, on My people.` : `${who} can remove you at any time, and you can stop helping at any time.`}</p>
    </div>
  );
}
