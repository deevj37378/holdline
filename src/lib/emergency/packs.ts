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
  /** Omitted when no official page we could read confirmed it; the UI then says "your local emergency number". */
  emergencyNumber?: { phone: string; source: Source };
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

const D = "2026-12-22";
const AFP_CYBER: Source = { url: "https://www.afp.gov.au/crimes/cybercrime", title: "Australian Federal Police: Cybercrime", checkedOn: D };
const ABA_SCAMS: Source = { url: "https://www.ausbanking.org.au/for-customers/scams/", title: "Australian Banking Association: Scams", checkedOn: D };
const SG_SCAMMED: Source = { url: "https://www.scamshield.gov.sg/i-have-been-scammed/", title: "ScamShield (Singapore Government): I've been scammed", checkedOn: D };
const SG_HOME: Source = { url: "https://www.scamshield.gov.sg/", title: "ScamShield (Singapore Government)", checkedOn: D };
const IN_I4C: Source = { url: "https://i4c.mha.gov.in/", title: "Indian Cybercrime Coordination Centre (Ministry of Home Affairs)", checkedOn: D };
const IN_SANCHAR: Source = { url: "https://sancharsaathi.gov.in/", title: "Sanchar Saathi (Department of Telecommunications)", checkedOn: D };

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

PACKS.AU = {
  code: "AU",
  name: "Australia",
  emergencyNumber: { phone: "000", source: AFP_CYBER },
  bankHelp: {
    id: "au-bank",
    label: "Call your bank straight away, using the number on the back of the card or its official website",
    note: "This is the Australian Banking Association's advice if you think you've been scammed.",
    source: ABA_SCAMS,
  },
  report: [
    {
      id: "au-reportcyber",
      label: "ReportCyber (Australian Cyber Security Centre)",
      phone: "1300 292 371",
      url: "https://www.cyber.gov.au/report-and-recover/report",
      note: "Also written 1300 CYBER1. 24/7.",
      source: ABA_SCAMS,
    },
    {
      id: "au-scamwatch",
      label: "Tell Scamwatch about the scam",
      url: "https://www.scamwatch.gov.au/report-a-scam",
      note: "Scamwatch collects reports to warn others. It doesn't reply to individual reports.",
      source: AFP_CYBER,
    },
    { id: "au-police-line", label: "Police Assistance Line (not urgent)", phone: "131 444", source: AFP_CYBER },
  ],
  support: [
    {
      id: "au-idcare",
      label: "IDCARE: free support if personal details or identity documents were shared",
      phone: "1800 595 160",
      url: "https://www.idcare.org/",
      source: ABA_SCAMS,
    },
  ],
  regionNotes: [],
};

PACKS.SG = {
  code: "SG",
  name: "Singapore",
  emergencyNumber: { phone: "999", source: SG_SCAMMED },
  bankHelp: {
    id: "sg-bank",
    label: "Contact your bank immediately",
    url: "https://www.scamshield.gov.sg/bank-s-anti-scam-hotline/",
    note: "ScamShield keeps a list of each bank's anti-scam hotline. The bank can act to stop further losses.",
    source: SG_SCAMMED,
  },
  report: [
    {
      id: "sg-police-hotline",
      label: "Police Hotline",
      phone: "1800-255-0000",
      url: "https://www.police.gov.sg/I-witness",
      note: "Or share information online through the I-Witness e-Service.",
      source: SG_SCAMMED,
    },
    {
      id: "sg-police-report",
      label: "File a police report online",
      url: "https://eservices1.police.gov.sg/phub/eservices/landingpage/police-report",
      source: SG_SCAMMED,
    },
  ],
  support: [
    {
      id: "sg-scamshield",
      label: "ScamShield Helpline, if you're not sure whether something is a scam",
      phone: "1799",
      note: "24/7.",
      source: SG_HOME,
    },
  ],
  regionNotes: [],
};

PACKS.IN = {
  code: "IN",
  name: "India",
  // The emergency number could not be read on an official page we could open (112.gov.in and mha.gov.in did not load), so it is not listed.
  bankHelp: {
    id: "in-1930",
    label: "Call the cybercrime helpline 1930 if money has been lost",
    phone: "1930",
    note: "Sanchar Saathi says: if you have lost money, call 1930 or report at cybercrime.gov.in. Also call your bank on the number on the card.",
    source: IN_SANCHAR,
  },
  report: [
    {
      id: "in-cybercrime-portal",
      label: "National Cyber Crime Reporting Portal",
      phone: "1930",
      url: "https://cybercrime.gov.in/",
      source: IN_I4C,
    },
    {
      id: "in-chakshu",
      label: "Chakshu: report a suspected fraud call or message (not for money already lost)",
      url: "https://sancharsaathi.gov.in/",
      source: IN_SANCHAR,
    },
  ],
  support: [],
  regionNotes: [],
};

export function getPack(code: CountryCode): CountryPack | undefined {
  return PACKS[code];
}

export function allSources(): Source[] {
  const seen = new Map<string, Source>();
  for (const p of Object.values(PACKS)) {
    if (!p) continue;
    const contacts = [p.bankHelp, ...p.report, ...p.support].filter(Boolean) as Contact[];
    for (const s of [p.emergencyNumber?.source, ...contacts.map((c) => c.source)]) if (s) seen.set(s.url, s);
  }
  return [...seen.values()];
}

export { FTC_SCAMMED };
