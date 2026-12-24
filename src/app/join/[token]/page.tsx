import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { peekInvite, pendingCodesFor } from "@/lib/people/repo";
import { ShowCode } from "./AcceptInvite";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { AcceptInvite } from "./AcceptInvite";
import { getT } from "@/lib/i18n/server";
import type { T } from "@/lib/i18n/core";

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
  const { t } = await getT();
  const [peek, s] = await Promise.all([peekInvite(token), getSession().catch(() => null)]);
  // The person who just accepted this link: show what happens next instead of "used".
  const mine = peek.state === "used" && s && peek.usedBy === s.user.id ? peek : null;
  const codes = mine && mine.kind !== "holder_invite" ? await pendingCodesFor(s!.user.id) : [];
  const code = !mine ? null : mine.kind === "contact_invite" ? (codes.find((c) => c.holderId === mine.createdBy)?.code ?? null) : (codes.find((c) => c.holderId === s!.user.id)?.code ?? null);

  return (
    <>
      <SiteHeader translated />
      <main id="main" className="large-type mx-auto grid max-w-2xl gap-6 px-4 pt-8">
        {mine ? (
          <>
            <h1 className="text-[2rem] font-bold leading-tight">{t("You accepted")}</h1>
            {code ? (
              <ShowCode code={code} />
            ) : (
              <Link href="/people?joined=1" className="btn btn-primary btn-big justify-self-start">
                {t("Go to My people")}
              </Link>
            )}
          </>
        ) : peek.state !== "ok" ? (
          <>
            <h1 className="text-[2rem] font-bold leading-tight">{t("This link doesn't work")}</h1>
            <p>{t(PROBLEM[peek.state])}</p>
            <Link href="/" className="btn btn-quiet btn-big justify-self-start">
              {t("Go to HoldLine")}
            </Link>
          </>
        ) : s?.user.id === peek.createdBy ? (
          <>
            <h1 className="text-[2rem] font-bold leading-tight">{t("This link is for {name}", { name: peek.toName })}</h1>
            <p>{t("You made it. Send it to {name}; it has to be accepted on their phone, not yours.", { name: peek.toName })}</p>
          </>
        ) : peek.kind === "lost_access" ? (
          <>
            <h1 className="text-[2rem] font-bold leading-tight">{t("{name} is helping you get back into HoldLine", { name: peek.fromName })}</h1>
            <p>{t("This starts a new, empty HoldLine on this phone, connected to {name}. Your old account isn't opened, moved or deleted, and {name} can't get into it. You can add your other people again afterwards.", { name: peek.fromName })}</p>
            <p className="card border-2 border-accent p-4">
              {t("Only accept if {name} told you about this themselves. After you accept, {name} will call you and ask for a code on your screen.", { name: peek.fromName })}
            </p>
            <Terms who={peek.fromName} youAre="holder" t={t} />
            <AcceptInvite token={token} label={t("Accept: start again with {name}", { name: peek.fromName })} signedIn={Boolean(s)} />
          </>
        ) : peek.kind === "contact_invite" ? (
          <>
            <h1 className="text-[2rem] font-bold leading-tight">{t("{name} would like you to be one of their trusted people", { name: peek.fromName })}</h1>
            <p>{t("When {name} isn't sure about a message, call or payment, they can ask you with one tap. You answer “Looks fine to me”, “Don't do it” or “I'll call you”.", { name: peek.fromName })}</p>
            <Terms who={peek.fromName} youAre="contact" t={t} />
            <AcceptInvite token={token} label={t("Accept: I'll help {name}", { name: peek.fromName })} signedIn={Boolean(s)} />
          </>
        ) : (
          <>
            <h1 className="text-[2rem] font-bold leading-tight">{t("{name} would like to be one of your trusted people", { name: peek.fromName })}</h1>
            <p>{t("Then, when you're not sure about a message, call or payment, you can ask {name} with one tap. Nothing is shared unless you choose to send it.", { name: peek.fromName })}</p>
            <p className="card border-2 border-accent p-4">
              {t("Only accept if you know {name} and they told you about this themselves, face to face or on a call you made. Someone you don't know may pretend to be family.", { name: peek.fromName })}
            </p>
            <Terms who={peek.fromName} youAre="holder" t={t} />
            <AcceptInvite token={token} label={t("Accept: add {name}", { name: peek.fromName })} signedIn={Boolean(s)} />
            <p className="text-ink-soft">{t("If you don't want this, just close this page. Nothing happens unless you press Accept.")}</p>
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

function Terms({ who, youAre, t }: { who: string; youAre: "holder" | "contact"; t: T }) {
  const sees =
    youAre === "holder"
      ? [t("Only a check you choose to send them, and the reasons"), t("“Is it really you?” when you ask it"), t("Only if you turn it on: that a check said Stop, not what it said")]
      : [
          t("Only a check {name} chooses to send you, and the reasons", { name: who }),
          t("“Is it really you?” when {name} asks it", { name: who }),
          t("Only if {name} turns it on: that a check said Stop, not what it said", { name: who }),
        ];
  return (
    <div className="card grid gap-3 p-5">
      <p className="font-bold">{youAre === "holder" ? t("What {name} will see", { name: who }) : t("What you'll see")}</p>
      <ul className="grid list-disc gap-1 pl-6">
        {sees.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      <p className="font-bold">{youAre === "holder" ? t("What {name} will never see", { name: who }) : t("What you'll never see")}</p>
      <ul className="grid list-disc gap-1 pl-6">
        <li>{t("Other checks or messages")}</li>
        <li>{t("Location, bank, money or accounts")}</li>
        <li>{t("Whether anything has been read")}</li>
      </ul>
      <p>{youAre === "holder" ? t("You can remove {name} at any time, on My people.", { name: who }) : t("{name} can remove you at any time, and you can stop helping at any time.", { name: who })}</p>
    </div>
  );
}
