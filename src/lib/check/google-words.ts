/** Safe Browsing wording and attribution. No server code, so pages can import it. */
export const SB_ADVISORY_URL = "https://developers.google.com/safe-browsing/v4/advisory";

export const THREAT_WORDS: Record<string, { label: string; learnMore: string }> = {
  SOCIAL_ENGINEERING: { label: "Suspected deceptive site", learnMore: "https://www.antiphishing.org/" },
  MALWARE: { label: "This site may harm your device", learnMore: "https://developers.google.com/search/docs/monitor-debug/security/malware" },
  UNWANTED_SOFTWARE: { label: "This site may contain harmful programs", learnMore: "https://www.google.com/about/unwanted-software-policy.html" },
  POTENTIALLY_HARMFUL_APPLICATION: { label: "This site may contain harmful apps", learnMore: "https://developers.google.com/search/docs/monitor-debug/security/malware" },
};

