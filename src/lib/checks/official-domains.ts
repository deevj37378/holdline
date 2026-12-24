/**
 * A small list of official domains, used only for look-alike comparison.
 * Each entry is the organisation's own site, opened on `checkedOn`.
 */
export type OfficialDomain = {
  domain: string;
  org: string;
  aliases: string[]; // names people use for the org, lower case
  sourceUrl: string;
  checkedOn: string;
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
  { domain: "hsbc.co.uk", org: "HSBC UK", aliases: ["hsbc"], sourceUrl: "https://hsbc.co.uk/", checkedOn: "2026-12-23" },
  { domain: "barclays.co.uk", org: "Barclays", aliases: ["barclays"], sourceUrl: "https://barclays.co.uk/", checkedOn: "2026-12-23" },
  { domain: "natwest.com", org: "NatWest", aliases: ["natwest"], sourceUrl: "https://natwest.com/", checkedOn: "2026-12-23" },
  { domain: "santander.co.uk", org: "Santander UK", aliases: ["santander"], sourceUrl: "https://santander.co.uk/", checkedOn: "2026-12-23" },
  { domain: "nationwide.co.uk", org: "Nationwide Building Society", aliases: ["nationwide"], sourceUrl: "https://nationwide.co.uk/", checkedOn: "2026-12-23" },
  { domain: "evri.com", org: "Evri", aliases: ["evri", "hermes"], sourceUrl: "https://evri.com/", checkedOn: "2026-12-23" },
  { domain: "chase.com", org: "Chase", aliases: ["chase"], sourceUrl: "https://chase.com/", checkedOn: "2026-12-23" },
  { domain: "bankofamerica.com", org: "Bank of America", aliases: ["bankofamerica", "bofa"], sourceUrl: "https://bankofamerica.com/", checkedOn: "2026-12-23" },
  { domain: "wellsfargo.com", org: "Wells Fargo", aliases: ["wellsfargo"], sourceUrl: "https://wellsfargo.com/", checkedOn: "2026-12-23" },
  { domain: "venmo.com", org: "Venmo", aliases: ["venmo"], sourceUrl: "https://venmo.com/", checkedOn: "2026-12-23" },
  { domain: "auspost.com.au", org: "Australia Post", aliases: ["auspost"], sourceUrl: "https://auspost.com.au/", checkedOn: "2026-12-23" },
  { domain: "commbank.com.au", org: "CommBank", aliases: ["commbank"], sourceUrl: "https://commbank.com.au/", checkedOn: "2026-12-23" },
  { domain: "westpac.com.au", org: "Westpac", aliases: ["westpac"], sourceUrl: "https://westpac.com.au/", checkedOn: "2026-12-23" },
  { domain: "anz.com.au", org: "ANZ", aliases: ["anz"], sourceUrl: "https://anz.com.au/", checkedOn: "2026-12-23" },
  { domain: "nab.com.au", org: "NAB", aliases: ["nab"], sourceUrl: "https://nab.com.au/", checkedOn: "2026-12-23" },
  { domain: "my.gov.au", org: "myGov (Australian Government)", aliases: ["mygov"], sourceUrl: "https://my.gov.au/", checkedOn: "2026-12-23" },
  { domain: "linkt.com.au", org: "Linkt (Australian toll roads)", aliases: ["linkt"], sourceUrl: "https://linkt.com.au/", checkedOn: "2026-12-23" },
  { domain: "singpost.com", org: "SingPost", aliases: ["singpost"], sourceUrl: "https://singpost.com/", checkedOn: "2026-12-23" },
  { domain: "dbs.com.sg", org: "DBS Singapore", aliases: ["dbs"], sourceUrl: "https://dbs.com.sg/", checkedOn: "2026-12-23" },
  { domain: "ocbc.com", org: "OCBC", aliases: ["ocbc"], sourceUrl: "https://ocbc.com/", checkedOn: "2026-12-23" },
  { domain: "iras.gov.sg", org: "IRAS (Singapore)", aliases: ["iras"], sourceUrl: "https://iras.gov.sg/", checkedOn: "2026-12-23" },
  { domain: "gov.sg", org: "Singapore Government", aliases: ["gov.sg"], sourceUrl: "https://gov.sg/", checkedOn: "2026-12-23" },
  { domain: "icici.bank.in", org: "ICICI Bank", aliases: ["icici"], sourceUrl: "https://icici.bank.in/", checkedOn: "2026-12-23" },
  { domain: "indiapost.gov.in", org: "India Post", aliases: ["indiapost"], sourceUrl: "https://indiapost.gov.in/", checkedOn: "2026-12-23" },
  { domain: "uidai.gov.in", org: "UIDAI (Aadhaar)", aliases: ["uidai", "aadhaar"], sourceUrl: "https://uidai.gov.in/", checkedOn: "2026-12-23" },
  { domain: "npci.org.in", org: "NPCI", aliases: ["npci"], sourceUrl: "https://npci.org.in/", checkedOn: "2026-12-23" },
  { domain: "santander.com", org: "Santander", aliases: ["santander"], sourceUrl: "https://santander.com/", checkedOn: "2026-12-23" },
  { domain: "bbva.com", org: "BBVA", aliases: ["bbva"], sourceUrl: "https://bbva.com/", checkedOn: "2026-12-23" },
  { domain: "bbva.mx", org: "BBVA México", aliases: ["bbva"], sourceUrl: "https://bbva.mx/", checkedOn: "2026-12-23" },
  { domain: "netflix.com", org: "Netflix", aliases: ["netflix"], sourceUrl: "https://netflix.com/", checkedOn: "2026-12-23" },
  { domain: "whatsapp.com", org: "WhatsApp", aliases: ["whatsapp"], sourceUrl: "https://whatsapp.com/", checkedOn: "2026-12-23" },
  { domain: "instagram.com", org: "Instagram", aliases: ["instagram"], sourceUrl: "https://instagram.com/", checkedOn: "2026-12-23" },
  { domain: "binance.com", org: "Binance", aliases: ["binance"], sourceUrl: "https://binance.com/", checkedOn: "2026-12-23" },
  { domain: "lloydsbank.com", org: "Lloyds Bank", aliases: ["lloyds", "lloydsbank"], sourceUrl: "https://lloydsbank.com/", checkedOn: "2026-12-23" },
  { domain: "correos.es", org: "Correos (Spain)", aliases: ["correos"], sourceUrl: "https://www.correos.es/", checkedOn: "2026-12-23" },
  { domain: "agenciatributaria.gob.es", org: "Agencia Tributaria (Spain)", aliases: ["agenciatributaria", "agencia tributaria"], sourceUrl: "https://www.agenciatributaria.gob.es/", checkedOn: "2026-12-23" },
  // Delivery firms (24 Dec). Several block automated visits to their home page, so where that happened the domain was
  // confirmed on the firm's own group or investor site, which links to it (named in sourceUrl).
  { domain: "royalmail.com", org: "Royal Mail", aliases: ["royalmail"], sourceUrl: "https://www.internationaldistributionservices.com/en/", checkedOn: "2026-12-24" },
  { domain: "parcelforce.com", org: "Parcelforce Worldwide", aliases: ["parcelforce"], sourceUrl: "https://www.internationaldistributionservices.com/en/", checkedOn: "2026-12-24" },
  { domain: "dhl.com", org: "DHL", aliases: ["dhl"], sourceUrl: "https://www.dhl.de/de/privatkunden.html", checkedOn: "2026-12-24" },
  { domain: "dhl.de", org: "DHL (Germany)", aliases: ["dhl"], sourceUrl: "https://www.dhl.de/de/privatkunden.html", checkedOn: "2026-12-24" },
  { domain: "fedex.com", org: "FedEx", aliases: ["fedex"], sourceUrl: "https://newsroom.fedex.com/", checkedOn: "2026-12-24" },
  { domain: "ups.com", org: "UPS", aliases: ["ups"], sourceUrl: "https://investors.ups.com/", checkedOn: "2026-12-24" },
  { domain: "dpd.co.uk", org: "DPD UK", aliases: ["dpd"], sourceUrl: "https://www.dpd.co.uk/", checkedOn: "2026-12-24" },
  { domain: "dpd.com", org: "DPD", aliases: ["dpd"], sourceUrl: "https://www.dpd.com/", checkedOn: "2026-12-24" },
  { domain: "bluedart.com", org: "Blue Dart", aliases: ["bluedart"], sourceUrl: "https://www.bluedart.com/", checkedOn: "2026-12-24" },
  { domain: "canadapost-postescanada.ca", org: "Canada Post", aliases: ["canadapost"], sourceUrl: "https://www.canadapost-postescanada.ca/cpc/en/home.page", checkedOn: "2026-12-24" },
];
