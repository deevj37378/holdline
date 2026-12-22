/**
 * Country packs for Emergency mode.
 *
 * Rule: every phone number and URL here was read on the official page named in
 * `source` on the `checkedOn` date. If a number could not be confirmed on an
 * official page it is left out and only the official site is linked.
 */

export type Source = { url: string; title: string; checkedOn: string };

export type Contact = {
  id: string;
  label: string;
  /** Exactly as published. Omitted when we could not confirm one. */
  phone?: string;
  url?: string;
  note?: string;
  source: Source;
};

export type CountryPack = {
  code: CountryCode;
  name: string;
  emergencyNumber: { phone: string; source: Source };
  /** Bank-side: how to reach your bank safely. */
  bankHelp?: Contact;
  /** Where to report, in order of preference. */
  report: Contact[];
  /** Optional extra help lines (e.g. for people 60+). */
  support: Contact[];
  /** Region notes, e.g. Scotland reports to Police Scotland. */
  regionNotes: string[];
};

export const COUNTRY_CODES = ["US", "GB", "IN", "AU", "SG", "OTHER"] as const;
export type CountryCode = (typeof COUNTRY_CODES)[number];

const FTC_SCAMMED: Source = {
  url: "https://consumer.ftc.gov/articles/what-do-if-you-were-scammed",
  title: "FTC: What To Do if You Were Scammed",
  checkedOn: "2026-12-22",
};
const IC3: Source = { url: "https://www.ic3.gov/", title: "FBI Internet Crime Complaint Center (IC3)", checkedOn: "2026-12-22" };
const ELDER_HOTLINE: Source = {
  url: "https://ovc.ojp.gov/program/stop-elder-fraud/providing-help-restoring-hope",
  title: "US Department of Justice, Office for Victims of Crime: National Elder Fraud Hotline",
  checkedOn: "2026-12-22",
};
const UK_STOP_THINK: Source = {
  url: "https://stopthinkfraud.campaign.gov.uk/reporting-fraud",
  title: "Stop! Think Fraud (UK Government): Reporting fraud",
  checkedOn: "2026-12-22",
};
const UK_159: Source = { url: "https://stopscamsuk.org.uk/159", title: "Stop Scams UK: 159", checkedOn: "2026-12-22" };
const UK_GOV_REPORT_FRAUD: Source = {
  url: "https://www.gov.uk/government/news/report-fraud-new-service-from-city-of-london-police",
  title: "GOV.UK: Report Fraud, new service from City of London Police",
  checkedOn: "2026-12-22",
};

export const PACKS: Partial<Record<CountryCode, CountryPack>> = {
  US: {
    code: "US",
    name: "United States",
    emergencyNumber: { phone: "911", source: IC3 },
    report: [
      {
        id: "us-ftc",
        label: "Report to the Federal Trade Commission",
        url: "https://reportfraud.ftc.gov/",
        source: FTC_SCAMMED,
      },
      {
        id: "us-ic3",
        label: "Report to the FBI's Internet Crime Complaint Center (IC3)",
        url: "https://complaint.ic3.gov/",
        note: "IC3 says it will never contact you directly for information or money, and does not work with recovery firms.",
        source: IC3,
      },
    ],
    support: [
      {
        id: "us-elder-hotline",
        label: "National Elder Fraud Hotline (for anyone 60 or older)",
        phone: "1-833-372-8311",
        note: "Also written 833-FRAUD-11. Monday to Friday, 10:00 a.m. to 6:00 p.m. Eastern time.",
        source: ELDER_HOTLINE,
      },
    ],
    regionNotes: [],
  },
  GB: {
    code: "GB",
    name: "United Kingdom",
    emergencyNumber: { phone: "999", source: UK_STOP_THINK },
    bankHelp: {
      id: "uk-159",
      label: "Call 159 to reach your bank's fraud team",
      phone: "159",
      note: "159 connects customers of most UK retail banks and cannot be spoofed.",
      source: UK_159,
    },
    report: [
      {
        id: "uk-report-fraud",
        label: "Report Fraud (England, Wales and Northern Ireland)",
        phone: "0300 123 2040",
        url: "https://www.reportfraud.police.uk/",
        note: "Report Fraud replaced Action Fraud on 4 December 2025. The phone number stayed the same.",
        source: UK_GOV_REPORT_FRAUD,
      },
      {
        id: "uk-police-scotland",
        label: "Police Scotland (if you live in Scotland)",
        phone: "101",
        source: UK_STOP_THINK,
      },
    ],
    support: [
      {
        id: "uk-7726",
        label: "Forward scam texts free of charge",
        phone: "7726",
        source: UK_STOP_THINK,
      },
      {
        id: "uk-phishing-email",
        label: "Forward scam emails to report@phishing.gov.uk",
        url: "mailto:report@phishing.gov.uk",
        source: UK_STOP_THINK,
      },
    ],
    regionNotes: ["In Scotland, report to Police Scotland on 101 instead of Report Fraud."],
  },
};

export function getPack(code: CountryCode): CountryPack | undefined {
  return PACKS[code];
}

export function allSources(): Source[] {
  const seen = new Map<string, Source>();
  for (const p of Object.values(PACKS)) {
    if (!p) continue;
    const contacts = [p.bankHelp, ...p.report, ...p.support].filter(Boolean) as Contact[];
    for (const s of [p.emergencyNumber.source, ...contacts.map((c) => c.source)]) seen.set(s.url, s);
  }
  return [...seen.values()];
}

export { FTC_SCAMMED };
