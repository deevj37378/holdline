import "server-only";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { createCaseFromDraft } from "@/lib/cases/repo";
import { addAccountWithFacts, addFact } from "@/lib/story/repo";
import type { Draft } from "@/lib/cases/draft";

/**
 * The sample case. Hand-written by the HoldLine team (not AI output), with a
 * fictional bank, people and `.example` domains. It goes through the same
 * validation and deterministic checks as any real case, so every status on
 * it is computed by code at the moment the copy is made.
 */
const NOTES =
  "Mum rang me upset on Monday. She says Northbank's fraud team called her on Thursday and told her someone at her branch is stealing from customers, so her savings aren't safe where they are. They told her to move them to a safe account they've set up, and not to tell anyone, even family, because staff might be involved. She has already moved £4,000 and says she'll move the remaining £11,000 on Friday. She says Joan from church got the same call and it was real. When I said it sounded like a scam she got angry and hung up.";

const MESSAGE =
  "NORTHBANK: Your account has been flagged for suspicious activity. Do not discuss this with branch staff. Your case officer David will call you today. Verify your details at northbank-secure.example";

const SAM_ACCOUNT =
  "Margaret told me on Sunday that the money is going to a new Northbank savings account in her own name, and that the man helping her is from head office. She said she'd been told to tell the branch it's for home improvements if they ask.";

export const SAMPLE_DRAFT: Draft = {
  personName: "Margaret",
  sources: [
    { key: "notes", givenBy: "Anna", occurredOn: "16 Dec", text: NOTES },
    { key: "messages", givenBy: "The sender", occurredOn: "10 Dec", text: MESSAGE },
  ],
  people: [
    { name: "Margaret", role: "person_at_risk", description: "74, Anna's mum" },
    { name: "David", role: "caller_or_sender", description: "Says he is Margaret's case officer at Northbank" },
    { name: "Joan", role: "named_person", description: "Margaret's friend from church" },
  ],
  organisations: [{ name: "Northbank", orgType: "bank" }],
  payments: [
    { status: "made", amount: "4,000", currency: "GBP", payee: "safe account they've set up", method: "bank_transfer", date: null, reason: "To protect her savings from a thief at the branch", quote: "She has already moved £4,000", source: "notes" },
    { status: "planned", amount: "11,000", currency: "GBP", payee: "safe account they've set up", method: "bank_transfer", date: "Friday", reason: null, quote: "the remaining £11,000 on Friday", source: "notes" },
  ],
  claims: [
    {
      quote: "move them to a safe account they've set up",
      source: "notes",
      summary: "The caller told her to move her savings to a 'safe account' to protect them.",
      saidBy: "Caller saying they're Northbank's fraud team",
      speakerOrgType: "bank",
      speakerOrgName: "Northbank",
      requestedAction: "move_money_to_protect",
      paymentMethod: "bank_transfer",
      namedPerson: null,
      suggestedRuleId: "safe-account",
    },
    {
      quote: "Verify your details at northbank-secure.example",
      source: "messages",
      summary: "The text gave a website to 'verify' her details.",
      saidBy: "Text signed NORTHBANK",
      speakerOrgType: "bank",
      speakerOrgName: "Northbank",
      requestedAction: "none",
      paymentMethod: "unknown",
      namedPerson: null,
      suggestedRuleId: "none",
    },
    {
      quote: "not to tell anyone, even family",
      source: "notes",
      summary: "The caller told her to keep it secret, even from family.",
      saidBy: "Caller saying they're Northbank's fraud team",
      speakerOrgType: "bank",
      speakerOrgName: "Northbank",
      requestedAction: "keep_secret",
      paymentMethod: "unknown",
      namedPerson: null,
      suggestedRuleId: "none",
    },
    {
      quote: "Joan from church got the same call and it was real",
      source: "notes",
      summary: "Margaret says her friend Joan got the same call and it was genuine.",
      saidBy: "Margaret",
      speakerOrgType: "family_or_friend",
      speakerOrgName: null,
      requestedAction: "none",
      paymentMethod: "unknown",
      namedPerson: "Joan",
      suggestedRuleId: "none",
    },
  ],
  gaps: ["Has the bank been told, on the number on Margaret's card?", "Which account did the £4,000 go to?", "Did Margaret give anyone her online banking details?"],
  warnings: [],
};

export async function createSampleCase(user: { id: string; name: string }) {
  const r = await createCaseFromDraft(user, SAMPLE_DRAFT, { relativeName: "Anna", title: "Margaret and the 'safe account'" });
  if (!r.ok) throw new Error("Sample case failed validation");
  const caseId = r.caseId;
  try {
    await fill(caseId, user);
  } catch (e) {
    // Never leave a half-built sample behind.
    await db.delete(schema.caseTable).where(eq(schema.caseTable.id, caseId));
    throw e;
  }
  return caseId;
}

async function fill(caseId: string, user: { id: string; name: string }) {
  await db.update(schema.caseTable).set({ isSample: true, country: "GB", moneyStatus: "planned", bankContacted: "unknown" }).where(eq(schema.caseTable.id, caseId));

  // A later account, given to someone else, where details differ.
  const { accountId } = await addAccountWithFacts(
    caseId,
    { kind: "told_to_family", givenBy: "Margaret", givenTo: "Sam (her brother)", occurredOn: "20 Dec", text: SAM_ACCOUNT, createdBy: user.id },
    null,
  );
  const accounts = await db.select().from(schema.storyAccount).where(eq(schema.storyAccount.caseId, caseId));
  const notes = accounts.find((a) => a.text === NOTES)!;
  await addFact(caseId, user.id, { accountId, field: "payee", value: "a new Northbank savings account in her own name", quote: "a new Northbank savings account in her own name" });
  await addFact(caseId, user.id, { accountId, field: "reason", value: "home improvements", quote: "tell the branch it's for home improvements" });
  await addFact(caseId, user.id, { accountId: notes.id, field: "payee", value: "a safe account they've set up", quote: "a safe account they've set up" });
  await addFact(caseId, user.id, { accountId: notes.id, field: "reason", value: "savings aren't safe where they are", quote: "her savings aren't safe where they are" });

  await db.insert(schema.caseEvent).values({ id: randomUUID(), caseId, text: "Anna told Margaret it was a scam. Margaret got angry and hung up.", occurredOn: "16 Dec", createdBy: user.id });
  await db.insert(schema.note).values([
    { id: randomUUID(), caseId, authorId: user.id, authorName: "Anna", text: "We love you and nobody is cross with you.", shared: true },
    { id: randomUUID(), caseId, authorId: user.id, authorName: "Anna", text: "Sam thinks we should go round together. I think one of us at a time is better.", shared: false },
  ]);
}
