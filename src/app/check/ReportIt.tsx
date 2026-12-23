"use client";

import { PACKS, COUNTRY_CODES, type CountryCode } from "@/lib/emergency/packs";
import { setCountry, useCountry } from "@/lib/country";

const NAMES: Record<CountryCode, string> = { US: "United States", GB: "United Kingdom", IN: "India", AU: "Australia", SG: "Singapore", OTHER: "Somewhere else" };

/** Under a Stop: where to report it, for the person's country. Only contacts read on an official page. */
export function ReportIt() {
  const country = useCountry();
  const pack = country && country !== "OTHER" ? PACKS[country] : undefined;
  return (
    <section aria-labelledby="report-h" className="card grid gap-3 p-5">
      <h3 id="report-h" className="text-[1.3rem] font-bold">
        Report it
      </h3>
      <p>Reporting helps stop it happening to someone else. You don&apos;t have to do it now.</p>
      {!country ? (
        <fieldset className="grid gap-2">
          <legend className="mb-2 font-semibold">Which country are you in? We&apos;ll remember it on this device only.</legend>
          {COUNTRY_CODES.map((c) => (
            <button key={c} type="button" className="btn btn-quiet btn-big justify-start text-left" onClick={() => setCountry(c)}>
              {NAMES[c]}
            </button>
          ))}
        </fieldset>
      ) : (
        <>
          {pack ? (
            <ul className="grid gap-3">
              {pack.report.map((r) => (
                <li key={r.id} className="grid gap-1">
                  <span className="font-semibold">{r.label}</span>
                  {r.phone && (
                    <a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} className="font-semibold">
                      Call {r.phone}
                    </a>
                  )}
                  {r.url && (
                    <a href={r.url} target="_blank" rel="noopener noreferrer" className="break-words">
                      {r.url.startsWith("mailto:") ? r.url.slice(7) : r.url.replace(/^https?:\/\//, "")}
                    </a>
                  )}
                  {r.note && <span className="text-ink-soft">{r.note}</span>}
                  <span className="text-[1rem] text-ink-soft">
                    Source: {r.source.title}, checked {r.source.checkedOn}
                  </span>
                </li>
              ))}
              {pack.regionNotes.map((n) => (
                <li key={n} className="text-ink-soft">
                  {n}
                </li>
              ))}
            </ul>
          ) : (
            <p>We don&apos;t have checked reporting details for your country yet. Your local police can tell you where to report it; don&apos;t use any number from the message.</p>
          )}
          <button type="button" className="btn btn-quiet btn-big justify-self-start" onClick={() => setCountry(null)}>
            {pack ? `Not in ${NAMES[country]}? Change country` : "Change country"}
          </button>
        </>
      )}
    </section>
  );
}
