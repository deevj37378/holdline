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
import { getT } from "@/lib/i18n/server";
import type { T } from "@/lib/i18n/core";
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
  incomplete: "Not finished",
};
const day = (d: Date, lang = "en-GB") =>
  d.toLocaleDateString(lang === "en" ? "en-GB" : lang, {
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
  const { t, lang } = await getT();
  const when = (d: Date) => day(d, lang);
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
          {t("People I help")}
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
                {t(x.kind === "call" ? "{name} checked a phone call on {date} and HoldLine said Stop. Give them a call." : x.kind === "payment" ? "{name} checked a payment on {date} and HoldLine said Stop. Give them a call." : "{name} checked a message on {date} and HoldLine said Stop. Give them a call.", { name: x.holderName, date: when(x.at) })}
              </li>
            ))}
          </ul>
        )}
        {checkups.length > 0 && (
          <ul className="grid gap-1">
            {checkups.map((c) => (
              <li key={c.id}>
                {t("{name}'s check-up: {done} of {of} done", { name: c.holderName, done: c.done, of: c.of })}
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
                    {t("{name}, {date}: you said “{answer}”", { name: w.holderName, date: when(w.createdAt), answer: t(ANSWER_WORDS[w.answer as Answer]) })}
                  </Link>
                </li>
              ))}
          </ul>
        )}
        <p className="text-ink-soft">
          {t("Helping someone? Send them a link. They choose whether to accept, on their own phone, and can remove you at any time. You only see what they send you.")}
        </p>
        <AddPerson kind="holder_invite" />
      </section>

      <section aria-labelledby="case-h" className="card grid gap-3 p-5">
        <h2 id="case-h" className="text-[1.4rem] font-bold">
          {t("Helping someone who won't believe it")}
        </h2>
        <p className="text-ink-soft">
          {t("Put what they've been told in one place, check what can be checked, ask the people named in the story, and plan one calm conversation.")}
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
                    {c.role === "owner" ? t("You started this") : t("You're helping")}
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
          {cases.length ? t("Start another") : t("Start")}
        </Link>
      </section>
    </>
  );

  return (
    <>
      <SiteHeader translated />
      <main
        id="main"
        className="large-type mx-auto grid max-w-2xl gap-6 px-4 pt-8"
      >
        <h1 className="text-[2rem] font-bold leading-tight">{t("My people")}</h1>
        {joined && (
          <p
            role="status"
            className="card border-2 border-ink p-4 font-semibold"
          >
            {trusted.some((p) => !p.confirmed) ? (
              <>
                {t("One more step")}: {t("call them on the number you already have and type the code on their screen below.")}
              </>
            ) : (
              <>
                ✓ {t("You're connected.")}{" "}
                {helping.length > 0 && trusted.length === 0 ? t("You'll see here when they ask for your help.") : t("They're on your list below.")}
              </>
            )}
          </p>
        )}
        {joined && userId && isGuest && pk.length === 0 && <PasskeyOffer justJoined />}

        {unanswered.length > 0 && (
          <section
            aria-labelledby="wait-h"
            className="card grid gap-3 border-2 border-accent p-5"
          >
            <h2 id="wait-h" className="text-[1.5rem] font-bold">
              {t("Waiting for your answer")}
            </h2>
            <ul className="grid gap-2">
              {unanswered.map((w) => (
                <li key={w.id}>
                  <Link
                    href={`/asks/${w.id}`}
                    className="btn btn-accent btn-big w-full justify-start text-left"
                  >
                    {w.kind === "is_it_you"
                      ? t("{name}: is it really you?", { name: w.holderName })
                      : t("{name} would like your help", { name: w.holderName })}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="trust-h" className="grid gap-4">
          <h2 id="trust-h" className="text-[1.5rem] font-bold">
            {t("People I trust")}
          </h2>
          {trusted.length === 0 ? (
            <div className="card grid gap-3 p-5">
              <p>
                {t("Choose up to {n} people you trust. When you're not sure about a message, a call or a payment, one tap asks them.", { n: MAX_PEOPLE })}
              </p>
              <WhatTheySee t={t} />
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
              {t("You have {n} people, the most HoldLine allows. Remove someone to add another.", { n: MAX_PEOPLE })}
            </p>
          )}
          {trusted.length > 0 && (
            <details className="card p-4">
              <summary className="cursor-pointer font-semibold">
                {t("What they see and don't see")}
              </summary>
              <div className="mt-3">
                <WhatTheySee t={t} />
              </div>
            </details>
          )}
          {people && people.invites.length > 0 && (
            <div className="grid gap-1">
              <h3 className="font-bold">{t("Links you've sent")}</h3>
              <ul>
                {people.invites.map((i) => (
                  <PendingInvite
                    key={i.id}
                    id={i.id}
                    toName={i.toName}
                    expires={i.expiresAt.toLocaleDateString(lang === "en" ? "en-GB" : lang, {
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
              {t("What I've asked")}
            </h2>
            <ul className="grid gap-2">
              {mine.map((m) => (
                <li key={m.id}>
                  <Link
                    href={`/asks/${m.id}`}
                    className="card block p-4 no-underline"
                  >
                    {m.kind === "is_it_you"
                      ? t("Is it really you?")
                      : t("A check ({result})", { result: t(RESULT[m.result ?? ""] ?? "result") })}
                    <span className="block text-ink-soft">
                      {when(m.createdAt)}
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
              {t("Helping someone else?")}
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

function WhatTheySee({ t }: { t: T }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <p className="font-bold">{t("They see")}</p>
        <ul className="grid list-disc gap-1 pl-6">
          <li>{t("A check you choose to send them, and the reasons")}</li>
          <li>{t("“Is it really you?” when you ask it")}</li>
          <li>
            {t("Only if you turn it on: that a check said Stop, not what it said")}
          </li>
        </ul>
      </div>
      <div>
        <p className="font-bold">{t("They never see")}</p>
        <ul className="grid list-disc gap-1 pl-6">
          <li>{t("Your other checks or your messages")}</li>
          <li>{t("Where you are")}</li>
          <li>{t("Your bank, money or accounts")}</li>
          <li>{t("Whether you've read anything")}</li>
        </ul>
      </div>
      <p className="sm:col-span-2">{t("You can remove anyone at any time.")}</p>
    </div>
  );
}
