import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { peekInvite } from "@/lib/people/repo";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { AcceptInvite } from "./AcceptInvite";

export const metadata: Metadata = { title: "An invitation", robots: { index: false, follow: false }, referrer: "no-referrer" };

const PROBLEM: Record<string, string> = {
  used: "This link has already been used. If that wasn't you, ask for a new one.",
  expired: "This link has expired. Ask the person who sent it for a new one.",
  revoked: "This link was turned off by the person who made it.",
  missing: "This link isn't complete or doesn't exist. Ask the person who sent it for a new one.",
};

/** Opening this page changes nothing. Only pressing Accept does. */
export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [peek, s] = await Promise.all([peekInvite(token), getSession().catch(() => null)]);

  return (
    <>
      <SiteHeader />
      <main id="main" className="large-type mx-auto grid max-w-2xl gap-6 px-4 pt-8">
        {peek.state !== "ok" ? (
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
  const them = youAre === "holder" ? who : "you";
  const owner = youAre === "holder" ? "you" : who;
  return (
    <div className="card grid gap-3 p-5">
      <p className="font-bold">{youAre === "holder" ? `What ${who} will see` : "What you'll see"}</p>
      <ul className="grid list-disc gap-1 pl-6">
        <li>Only a check {owner} chooses to send{youAre === "holder" ? "" : " you"}, and the reasons</li>
        <li>&ldquo;Is it really you?&rdquo; when {owner} asks it</li>
        <li>Only if {owner} turns it on: that a check said Stop, not what it said</li>
      </ul>
      <p className="font-bold">{youAre === "holder" ? `What ${who} will never see` : "What you'll never see"}</p>
      <ul className="grid list-disc gap-1 pl-6">
        <li>Other checks or messages</li>
        <li>Location, bank, money or accounts</li>
        <li>Whether anything has been read</li>
      </ul>
      <p>
        {youAre === "holder" ? `You can remove ${them} at any time, on My people.` : `${who} can remove you at any time, and you can stop helping at any time.`}
      </p>
    </div>
  );
}
