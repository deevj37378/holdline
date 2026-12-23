import Link from "next/link";
import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { listCases } from "@/lib/cases/repo";
import { MAX_PEOPLE, myPeople, pendingCodesFor } from "@/lib/people/repo";
import {
  ANSWER_WORDS,
  asksForMe,
  myAsks,
  type Answer,
} from "@/lib/people/asks";
import { pushPublicKey } from "@/lib/push/send";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { PushSetup } from "@/components/PushSetup";
import { sharedProtectFor } from "@/lib/protect/repo";
import { stopAlertsFor } from "@/lib/people/asks";
import {
  AddPerson,
  HelpingPerson,
  PasskeyOffer,
  PendingInvite,
  TrustedPerson,
} from "./PeopleParts";

export const metadata: Metadata = { title: "My people" };

const RESULT: Record<string, string> = {
  stop: "Stop",
  check_first: "Check first",
  nothing_found: "No warning signs",
};
const day = (d: Date) =>
  d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export default async function PeoplePage({
  searchParams,
}: {
  searchParams: Promise<{ joined?: string }>;
}) {
  const joined = (await searchParams).joined === "1";
  const s = await getSession();
  const userId = s?.user.id;
  const checkups = userId ? await sharedProtectFor(userId).catch(() => []) : [];
  const stops = userId ? await stopAlertsFor(userId).catch(() => []) : [];
  const [people, waiting, mine, cases, pk, codes] = userId
    ? await Promise.all([
        myPeople(userId),
        asksForMe(userId),
        myAsks(userId),
        listCases(userId),
        db
          .select({ id: schema.passkey.id })
          .from(schema.passkey)
          .where(eq(schema.passkey.userId, userId))
          .limit(1),
        pendingCodesFor(userId),
      ])
    : [null, [], [], [], [], []];
  const codeFor = new Map(codes.map((c) => [c.id, c.code]));
  const trusted = people?.trusted ?? [];
  const helping = people?.helping ?? [];
  const unanswered = waiting.filter((w) => !w.answer);
  const isGuest = Boolean(
    (s?.user as { isAnonymous?: boolean | null } | undefined)?.isAnonymous,
  );
  const inCircle = trusted.length > 0 || helping.length > 0;

  const helpSections = (
    <>
      <section aria-labelledby="help-h" className="grid gap-4">
        <h2 id="help-h" className="text-[1.5rem] font-bold">
          People I help
        </h2>
        {helping.length > 0 && (
          <ul className="grid gap-3">
            {helping.map((p) => (
              <HelpingPerson
                key={p.id}
                id={p.id}
                name={p.name}
                code={codeFor.get(p.id) ?? null}
                confirmed={p.confirmed}
                confirmBy={p.confirmBy}
              />
            ))}
          </ul>
        )}
        {stops.length > 0 && (
          <ul className="grid gap-2">
            {stops.map((x, i) => (
              <li key={i} className="card border-danger bg-danger-bg p-4">
                {x.holderName} checked {x.kind === "call" ? "a phone call" : x.kind === "payment" ? "a payment" : "a message"} on {day(x.at)} and HoldLine said Stop. Give them a call.
              </li>
            ))}
          </ul>
        )}
        {checkups.length > 0 && (
          <ul className="grid gap-1">
            {checkups.map((c) => (
              <li key={c.id}>
                {c.holderName}&apos;s check-up: {c.done} of {c.of} done
              </li>
            ))}
          </ul>
        )}
        {waiting.some((w) => w.answer) && (
          <ul className="grid gap-1">
            {waiting
              .filter((w) => w.answer)
              .map((w) => (
                <li key={w.id}>
                  <Link href={`/asks/${w.id}`}>
                    {w.holderName}, {day(w.createdAt)}: you said &ldquo;
                    {ANSWER_WORDS[w.answer as Answer]}&rdquo;
                  </Link>
                </li>
              ))}
          </ul>
        )}
        <p className="text-ink-soft">
          Helping someone? Send them a link. They choose whether to accept, on
          their own phone, and can remove you at any time. You only see what
          they send you.
        </p>
        <AddPerson kind="holder_invite" />
      </section>

      <section aria-labelledby="case-h" className="card grid gap-3 p-5">
        <h2 id="case-h" className="text-[1.4rem] font-bold">
          Helping someone who won&apos;t believe it
        </h2>
        <p className="text-ink-soft">
          Put what they&apos;ve been told in one place, check what can be
          checked, ask the people named in the story, and plan one calm
          conversation.
        </p>
        {cases.length > 0 && (
          <ul className="grid gap-2">
            {cases.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/cases/${c.id}`}
                  className="card block p-4 no-underline hover:border-line"
                >
                  <span className="font-bold">{c.title}</span>
                  <span className="block text-[1rem] text-ink-soft">
                    {c.role === "owner" ? "You started this" : "You're helping"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link
          href={s ? "/cases/new" : "/start"}
          className="btn btn-quiet btn-big justify-self-start"
        >
          {cases.length ? "Start another" : "Start"}
        </Link>
      </section>
    </>
  );

  return (
    <>
      <SiteHeader />
      <main
        id="main"
        className="large-type mx-auto grid max-w-2xl gap-6 px-4 pt-8"
      >
        <h1 className="text-[2rem] font-bold leading-tight">My people</h1>
        {joined && (
          <p
            role="status"
            className="card border-2 border-ink p-4 font-semibold"
          >
            ✓ You&apos;re connected.{" "}
            {helping.length > 0 && trusted.length === 0
              ? "You'll see here when they ask for your help."
              : "They're on your list below."}
          </p>
        )}
        {joined && userId && isGuest && pk.length === 0 && <PasskeyOffer justJoined />}

        {unanswered.length > 0 && (
          <section
            aria-labelledby="wait-h"
            className="card grid gap-3 border-2 border-accent p-5"
          >
            <h2 id="wait-h" className="text-[1.5rem] font-bold">
              Waiting for your answer
            </h2>
            <ul className="grid gap-2">
              {unanswered.map((w) => (
                <li key={w.id}>
                  <Link
                    href={`/asks/${w.id}`}
                    className="btn btn-accent btn-big w-full justify-start text-left"
                  >
                    {w.kind === "is_it_you"
                      ? `${w.holderName}: is it really you?`
                      : `${w.holderName} would like your help`}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="trust-h" className="grid gap-4">
          <h2 id="trust-h" className="text-[1.5rem] font-bold">
            People I trust
          </h2>
          {trusted.length === 0 ? (
            <div className="card grid gap-3 p-5">
              <p>
                Choose up to {MAX_PEOPLE} people you trust. When you&apos;re not
                sure about a message, a call or a payment, one tap asks them.
              </p>
              <WhatTheySee />
            </div>
          ) : (
            <ul className="grid gap-3">
              {trusted.map((p) => (
                <TrustedPerson
                  key={p.id}
                  id={p.id}
                  name={p.name}
                  alertOnStop={p.alertOnStop}
                  confirmed={p.confirmed}
                  confirmBy={p.confirmBy}
                  code={codeFor.get(p.id) ?? null}
                />
              ))}
            </ul>
          )}
          {trusted.length < MAX_PEOPLE ? (
            <AddPerson kind="contact_invite" />
          ) : (
            <p className="text-ink-soft">
              You have {MAX_PEOPLE} people, the most HoldLine allows. Remove
              someone to add another.
            </p>
          )}
          {trusted.length > 0 && (
            <details className="card p-4">
              <summary className="cursor-pointer font-semibold">
                What they see and don&apos;t see
              </summary>
              <div className="mt-3">
                <WhatTheySee />
              </div>
            </details>
          )}
          {people && people.invites.length > 0 && (
            <div className="grid gap-1">
              <h3 className="font-bold">Links you&apos;ve sent</h3>
              <ul>
                {people.invites.map((i) => (
                  <PendingInvite
                    key={i.id}
                    id={i.id}
                    toName={i.toName}
                    expires={i.expiresAt.toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "long",
                    })}
                  />
                ))}
              </ul>
            </div>
          )}
        </section>

        {mine.length > 0 && (
          <section aria-labelledby="asked-h" className="grid gap-2">
            <h2 id="asked-h" className="text-[1.4rem] font-bold">
              What I&apos;ve asked
            </h2>
            <ul className="grid gap-2">
              {mine.map((m) => (
                <li key={m.id}>
                  <Link
                    href={`/asks/${m.id}`}
                    className="card block p-4 no-underline"
                  >
                    {m.kind === "is_it_you"
                      ? "Is it really you?"
                      : `A check (${RESULT[m.result ?? ""] ?? "result"})`}
                    <span className="block text-ink-soft">
                      {day(m.createdAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {userId && inCircle && (
          <PushSetup
            vapidKey={pushPublicKey()}
            who={
              trusted.length && helping.length
                ? "both"
                : trusted.length
                  ? "holder"
                  : "contact"
            }
          />
        )}
        {userId && isGuest && pk.length === 0 && inCircle && !joined && <PasskeyOffer />}

        {trusted.length > 0 && helping.length === 0 ? (
          <details className="card p-4">
            <summary className="cursor-pointer font-semibold">
              Helping someone else?
            </summary>
            <div className="mt-4 grid gap-6">{helpSections}</div>
          </details>
        ) : (
          <>{helpSections}</>
        )}
      </main>
      <SiteFooter />
    </>
  );
}

function WhatTheySee() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <p className="font-bold">They see</p>
        <ul className="grid list-disc gap-1 pl-6">
          <li>A check you choose to send them, and the reasons</li>
          <li>&ldquo;Is it really you?&rdquo; when you ask it</li>
          <li>
            Only if you turn it on: that a check said Stop, not what it said
          </li>
        </ul>
      </div>
      <div>
        <p className="font-bold">They never see</p>
        <ul className="grid list-disc gap-1 pl-6">
          <li>Your other checks or your messages</li>
          <li>Where you are</li>
          <li>Your bank, money or accounts</li>
          <li>Whether you&apos;ve read anything</li>
        </ul>
      </div>
      <p className="sm:col-span-2">You can remove anyone at any time.</p>
    </div>
  );
}
