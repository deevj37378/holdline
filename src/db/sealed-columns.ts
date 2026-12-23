/** Every sealed column, by table. Used by the conversion script and the raw-table test. */
export const SEALED_COLUMNS: Record<string, string[]> = {
  case: ["title", "person_name"],
  case_member: ["display_name"],
  story_account: ["given_by", "given_to", "occurred_on", "text"],
  case_person: ["name", "description"],
  case_org: ["name"],
  payment: ["amount", "currency", "payee", "date", "reason", "quote"],
  claim: ["quote", "summary", "said_by", "speaker_org_name", "named_person"],
  claim_check: ["summary", "what_was_checked", "cannot_prove"],
  case_event: ["occurred_on", "text"],
  activity: ["actor_name", "action"],
  rehearsal_turn: ["text"],
  share_link: ["asker_name", "recipient_name", "question"],
  account_fact: ["value", "quote"],
  task: ["title"],
  note: ["author_name", "text"],
};
