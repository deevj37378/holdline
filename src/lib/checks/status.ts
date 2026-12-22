export const CLAIM_STATUSES = ["contradicted", "supported", "cannot_confirm", "not_checked"] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const STATUS_LABEL: Record<ClaimStatus, string> = {
  contradicted: "Doesn't match",
  supported: "Matches",
  cannot_confirm: "Can't confirm",
  not_checked: "Not checked yet",
};

/** One contradiction outweighs any support: a real address can still carry a false request. */
export function combineStatuses(statuses: ClaimStatus[]): ClaimStatus {
  if (statuses.includes("contradicted")) return "contradicted";
  if (statuses.includes("supported")) return "supported";
  if (statuses.includes("cannot_confirm")) return "cannot_confirm";
  return "not_checked";
}

export const NOTHING_CONTRADICTS = "Nothing contradicts this yet. That doesn't mean it's genuine.";
