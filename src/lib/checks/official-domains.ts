/**
 * A small list of official domains, used only for look-alike comparison.
 * Each entry is the organisation's own site, opened on `checkedOn`.
 * `fictional` entries exist only for the labelled sample case.
 */
export type OfficialDomain = {
  domain: string;
  org: string;
  aliases: string[]; // names people use for the org, lower case
  sourceUrl: string;
  checkedOn: string;
  fictional?: boolean;
};

export const OFFICIAL_DOMAINS: OfficialDomain[] = [
  { domain: "gov.uk", org: "UK Government (GOV.UK)", aliases: ["gov.uk", "hmrc", "dwp"], sourceUrl: "https://www.gov.uk/", checkedOn: "2026-12-22" },
  { domain: "police.uk", org: "UK police forces", aliases: ["police"], sourceUrl: "https://www.police.uk/", checkedOn: "2026-12-22" },
  { domain: "nhs.uk", org: "NHS", aliases: ["nhs"], sourceUrl: "https://www.nhs.uk/", checkedOn: "2026-12-22" },
  { domain: "ftc.gov", org: "US Federal Trade Commission", aliases: ["ftc"], sourceUrl: "https://www.ftc.gov/", checkedOn: "2026-12-22" },
  { domain: "irs.gov", org: "US Internal Revenue Service", aliases: ["irs"], sourceUrl: "https://www.irs.gov/", checkedOn: "2026-12-22" },
  { domain: "ssa.gov", org: "US Social Security Administration", aliases: ["social security", "ssa"], sourceUrl: "https://www.ssa.gov/", checkedOn: "2026-12-22" },
  { domain: "usps.com", org: "US Postal Service", aliases: ["usps"], sourceUrl: "https://www.usps.com/", checkedOn: "2026-12-22" },
  { domain: "microsoft.com", org: "Microsoft", aliases: ["microsoft", "windows"], sourceUrl: "https://www.microsoft.com/", checkedOn: "2026-12-22" },
  { domain: "apple.com", org: "Apple", aliases: ["apple", "icloud"], sourceUrl: "https://www.apple.com/", checkedOn: "2026-12-22" },
  { domain: "amazon.com", org: "Amazon", aliases: ["amazon"], sourceUrl: "https://www.amazon.com/", checkedOn: "2026-12-22" },
  { domain: "paypal.com", org: "PayPal", aliases: ["paypal"], sourceUrl: "https://www.paypal.com/", checkedOn: "2026-12-22" },
  {
    domain: "northbank.example",
    org: "Northbank (fictional bank in the sample case)",
    aliases: ["northbank"],
    sourceUrl: "https://www.iana.org/help/example-domains",
    checkedOn: "2026-12-22",
    fictional: true,
  },
];
