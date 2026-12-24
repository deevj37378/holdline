import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { contactAsk, holderAsk } from "@/lib/people/asks";
import { siteOrigin } from "@/lib/request";
import { defangText } from "@/lib/text/defang";
import { SiteHeader, SiteFooter } from "@/components/SiteHeader";
import { AskStatus } from "./AskStatus";
import { getT } from "@/lib/i18n/server";
import { AnswerButtons } from "./AnswerButtons";
import { CaseFromAsk } from "./CaseFromAsk";

export const metadata: Metadata = { title: "A request for help", description: "Open it on your own phone.", openGraph: { title: "HoldLine", description: "Open it on your own phone." }, twitter: { title: "HoldLine", description: "Open it on your own phone." }, robots: { index: false, follow: false } };

const SHAPE: Record<string, [string, string]> = { stop: ["■", "Stop"], check_first: ["▲", "Check first"], nothing_found: ["●", "No warning signs found"], incomplete: ["◌", "Not finished"] };

export default async function AskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession().catch(() => null);
  const ok = /^[0-9a-f-]{36}$/.test(id);
  const asHolder = s && ok ? await holderAsk(id, s.user.id) : null;
  const asContact = s && ok && !asHolder ? await contactAsk(id, s.user.id) : null;
  const { t } = await getT();

  return (
    <>
      <SiteHeader translated />
      <main id="main" className="large-type mx-auto grid max-w-2xl gap-6 px-4 pt-8">
        {asHolder ? (
          <AskStatus initial={asHolder} url={`${await siteOrigin()}/asks/${id}`} />
        ) : asContact ? (
          asContact.kind === "is_it_you" ? (
            <>
              <h1 className="text-[2rem] font-bold leading-tight">{t("{name} is asking: are you contacting them right now?", { name: asContact.holderName })}</h1>
              <p>{t("Someone may be calling or messaging {name} and saying they're you. Answer truthfully. If it isn't you, say so: then call {name} yourself if you can.", { name: asContact.holderName })}</p>
              <AnswerButtons askId={id} kind="is_it_you" current={asContact.myAnswer} holderName={asContact.holderName} />
            </>
          ) : (
            <>
              <h1 className="text-[2rem] font-bold leading-tight">{asContact.payload?.kind === "payment" ? t("{name} would like your help with a payment", { name: asContact.holderName }) : t("{name} would like your help", { name: asContact.holderName })}</h1>
              {asContact.payload ? (
                <>
                  <section aria-labelledby="said-h" className="card grid gap-3 p-5">
                    <h2 id="said-h" className="text-[1.3rem] font-bold">
                      {t("What HoldLine showed {name}:", { name: asContact.holderName })} <span>{SHAPE[asContact.payload.result][0]} {t(SHAPE[asContact.payload.result][1])}</span>
                    </h2>
                    <p className="font-semibold">{asContact.payload.heading}</p>
                    {asContact.payload.reasons.length > 0 && (
                      <ul className="grid gap-2">
                        {asContact.payload.reasons.map((r, i) => (
                          <li key={i}>
                            {r.text}
                            {r.quote && <span className="mt-1 block break-words rounded bg-sunk p-2 text-[1rem]">&ldquo;{defangText(r.quote)}&rdquo;</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                  {asContact.payload.text.trim() && (
                    <section aria-labelledby="msg-h" className="grid gap-2">
                      <h2 id="msg-h" className="text-[1.3rem] font-bold">
                        {asContact.payload.kind === "call"
                          ? t("What they told HoldLine about the call")
                          : asContact.payload.kind === "payment"
                            ? t("What they told HoldLine about the payment")
                            : t("The message they checked")}
                      </h2>
                      <p className="whitespace-pre-wrap break-words rounded-lg border-2 border-line bg-sunk p-4 text-[1.05rem]">{defangText(asContact.payload.text)}</p>
                      <p className="text-[1rem] text-ink-soft">{t("Links are shown broken on purpose, so nobody opens them by accident.")}</p>
                    </section>
                  )}
                </>
              ) : (
                <p>{t("The details of this check are no longer available.")}</p>
              )}
              <AnswerButtons askId={id} kind="check" current={asContact.myAnswer} holderName={asContact.holderName} />
              {asContact.others.length > 0 && (
                <p className="text-ink-soft">{t("Someone else they asked has also answered.")}</p>
              )}
              {asContact.payload && <CaseFromAsk askId={id} holderName={asContact.holderName} consent={asContact.caseConsent} />}
            </>
          )
        ) : (
          <>
            <h1 className="text-[2rem] font-bold leading-tight">{t("This isn't available")}</h1>
            <p>
              {s
                ? t("Only the person who asked, and the people they asked, can see this. If it was sent to you, open it on the phone where you accepted their invitation.")
                : t("Sign in on the phone where you accepted the invitation to see this.")}
            </p>
            {!s && (
              <Link href="/sign-in" className="btn btn-primary btn-big justify-self-start">
                {t("Sign in")}
              </Link>
            )}
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
