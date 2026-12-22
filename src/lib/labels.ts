import type { OrgType, RequestedAction, ClaimPaymentMethod } from "@/lib/checks/process-rules";

export const ORG_TYPE_LABEL: Record<OrgType, string> = {
  bank: "Bank",
  police: "Police",
  government: "Government office",
  tech_company: "Tech company",
  business: "Business or service",
  family_or_friend: "Family member or friend",
  romance_contact: "Someone they met online",
  unknown: "Not clear",
};

export const ACTION_LABEL: Record<RequestedAction, string> = {
  move_money_to_protect: "Move money to keep it safe",
  hand_over_card_or_pin: "Hand over a card or PIN",
  withdraw_cash_for_collection: "Withdraw cash for someone to collect",
  buy_gift_cards: "Buy gift cards",
  pay: "Make a payment",
  install_remote_access: "Install an app or give screen access",
  keep_secret: "Keep it secret",
  unsolicited_support_contact: "Accept unexpected tech support",
  share_passcode: "Share a passcode",
  none: "Nothing asked",
};

export const METHOD_LABEL: Record<ClaimPaymentMethod, string> = {
  bank_transfer: "Bank transfer",
  card: "Card",
  cash: "Cash",
  gift_card: "Gift cards",
  crypto: "Cryptocurrency",
  wire: "Money transfer service",
  cheque: "Cheque",
  other: "Other",
  unknown: "Not stated",
  none: "No payment",
};

export const PERSON_ROLE_LABEL = {
  person_at_risk: "The person you're worried about",
  caller_or_sender: "Caller or sender",
  named_person: "Someone named in the story",
  family: "Family or friend",
  other: "Other",
} as const;

export const SOURCE_LABEL = { notes: "What you wrote", messages: "Pasted messages", screenshots: "Text from screenshots" } as const;
