import type { Move } from "./moves";

export const BITDEFENDER = {
  title: "How to talk to someone caught in a romance scam who won't listen",
  publisher: "Bitdefender (Cristina Popov), with clinical psychologist Anca Ivu",
  url: "https://www.bitdefender.com/en-us/blog/hotforsecurity/how-to-talk-to-romance-scam-victim",
  date: "6 May 2026",
  checkedOn: "2026-12-22",
};

export const UNREAD_SOURCES = [
  { title: "Scamwatch: Help someone who's being scammed", url: "https://www.scamwatch.gov.au/stop-check-protect/help-someone-whos-being-scammed" },
  { title: "AARP: Scam victims in denial", url: "https://www.aarp.org/money/scams-fraud/victims-in-denial/" },
];

/** Where each move comes from. `quote` is verbatim from BITDEFENDER; null means it's our own addition. */
export const MOVE_BASIS: Record<Move, { quote: string | null; note?: string }> = {
  open_question: { quote: "How could we double-check this safely?" },
  listens_reflects: { quote: "I'm not trying to prove you wrong. I just want to understand." },
  feeling_without_blame: { quote: "Even subtle reactions—tone of voice, frustration, disbelief—can come across as judgment." },
  normalises: { quote: null, note: "Our addition: lowering shame so it's easier to talk. Not stated in the source we read." },
  offers_check_together: { quote: "Let's agree to check together before any big decision" },
  leaves_choice: { quote: "You decide. But can we look at a few things together?" },
  asks_pause: { quote: "Focus on staying connected, asking questions, and creating small moments of reflection" },
  accuses: { quote: "Instead of opening the conversation, they can make the person feel judged or attacked" },
  shames: { quote: "Instead of opening the conversation, they can make the person feel judged or attacked" },
  ultimatum: { quote: null, note: "The source lists pushing for immediate action (“end this today”) as backfiring; we read this as covering ultimatums." },
  piles_evidence: { quote: "Rather than presenting conclusions, guide them toward their own." },
  takes_control: { quote: null, note: "Follows from “You decide” in the source, and from HoldLine's rule that the person keeps control." },
  mocks_relationship: { quote: null, note: "Our addition: belittling the person they trust tends to make them defend it." },
};
