import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  date,
  primaryKey,
  index,
  uniqueIndex,
  bigint,
  jsonb,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { sealed } from "./sealed";

/* ---------- Better Auth tables (shape required by better-auth core) ---------- */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  isAnonymous: boolean("is_anonymous").default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Better Auth's own rate limiter (storage: "database"). */
export const authRateLimit = pgTable("auth_rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

/* ---------- Abuse and cost controls ---------- */

/** Fixed-window counters for per-user and per-IP limits. key = "<scope>:<subject>:<window>" */
export const rateCounter = pgTable("rate_counter", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

/** One row per UTC day. Spend is stored in micro-dollars to stay integer. */
export const aiSpend = pgTable(
  "ai_spend",
  {
    day: date("day").notNull(),
    model: text("model").notNull(),
    microUsd: integer("micro_usd").notNull().default(0),
    calls: integer("calls").notNull().default(0),
    /** Workers AI meters its free allowance in neurons. */
    neurons: integer("neurons").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.model] })],
);

/* ---------- Cases ---------- */

export const caseTable = pgTable("case", {
  id: text("id").primaryKey(),
  title: sealed("case", "title").notNull(),
  /** First name, or how the relative refers to them. */
  personName: sealed("case", "person_name").notNull(),
  personAge: integer("person_age"),
  country: text("country"), // emergency pack code
  isSample: boolean("is_sample").notNull().default(false),
  /** Facts the rule engine needs; set by the relative, never by the AI. */
  dangerToLife: boolean("danger_to_life").notNull().default(false),
  moneyMovingNow: boolean("money_moving_now").notNull().default(false),
  bankContacted: text("bank_contacted").notNull().default("unknown"), // yes | no | unknown
  moneyStatus: text("money_status").notNull().default("unknown"), // sent | planned | none | unknown
  talkPractisedAt: timestamp("talk_practised_at", { withTimezone: true }),
  talkHadAt: timestamp("talk_had_at", { withTimezone: true }),
  /** One main person to talk to them, so they aren't surrounded. */
  mainTalkerUserId: text("main_talker_user_id"),
  gaps: jsonb("gaps").$type<string[]>().notNull().default([]),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastActivityAt: timestamp("last_activity_at", { withTimezone: true }).notNull().defaultNow(),
});

export const caseMember = pgTable(
  "case_member",
  {
    caseId: text("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // owner | helper
    displayName: sealed("case_member", "display_name").notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.caseId, t.userId] }), index("case_member_user_idx").on(t.userId)],
);

/**
 * One account of the story: what someone said, when, to whom. Pasted messages,
 * what the person said on the phone, what they later shared themselves.
 * `text` is the source every quote is checked against.
 */
export const storyAccount = pgTable(
  "story_account",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // message | told_to_family | shared_by_person | note
    givenBy: sealed("story_account", "given_by").notNull(),
    givenTo: sealed("story_account", "given_to"),
    occurredOn: sealed("story_account", "occurred_on"), // free text date the user gave, e.g. "Mon 2 Dec"
    text: sealed("story_account", "text").notNull(),
    injectionWarnings: jsonb("injection_warnings").$type<string[]>().notNull().default([]),
    screenshotCount: integer("screenshot_count").notNull().default(0),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("story_account_case_idx").on(t.caseId)],
);

export const casePerson = pgTable(
  "case_person",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    name: sealed("case_person", "name").notNull(),
    role: text("role").notNull(), // person_at_risk | caller_or_sender | named_person | family | other
    description: sealed("case_person", "description"),
  },
  (t) => [index("case_person_case_idx").on(t.caseId)],
);

export const caseOrg = pgTable(
  "case_org",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    name: sealed("case_org", "name").notNull(),
    orgType: text("org_type").notNull(),
  },
  (t) => [index("case_org_case_idx").on(t.caseId)],
);

export const payment = pgTable(
  "payment",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    accountId: text("account_id").references(() => storyAccount.id, { onDelete: "set null" }),
    status: text("status").notNull(), // made | planned
    amount: sealed("payment", "amount"), // decimal as text, as stated
    currency: sealed("payment", "currency"),
    payee: sealed("payment", "payee"),
    method: text("method"),
    date: sealed("payment", "date"),
    reason: sealed("payment", "reason"),
    quote: sealed("payment", "quote"),
  },
  (t) => [index("payment_case_idx").on(t.caseId)],
);

export const claim = pgTable(
  "claim",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    accountId: text("account_id")
      .notNull()
      .references(() => storyAccount.id, { onDelete: "cascade" }),
    quote: sealed("claim", "quote").notNull(),
    summary: sealed("claim", "summary").notNull(),
    saidBy: sealed("claim", "said_by").notNull(),
    /** Structured fields used by deterministic checks. */
    speakerOrgType: text("speaker_org_type").notNull().default("unknown"),
    speakerOrgName: sealed("claim", "speaker_org_name"),
    requestedAction: text("requested_action").notNull().default("none"),
    paymentMethod: text("payment_method").notNull().default("unknown"),
    domains: jsonb("domains").$type<string[]>().notNull().default([]),
    namedPerson: sealed("claim", "named_person"),
    suggestedRuleId: text("suggested_rule_id"),
    /** Derived by code from the checks below. */
    status: text("status").notNull().default("not_checked"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("claim_case_idx").on(t.caseId)],
);

export const claimCheck = pgTable(
  "claim_check",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    claimId: text("claim_id")
      .notNull()
      .references(() => claim.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // domain | process | people | call
    status: text("status").notNull(), // contradicted | supported | cannot_confirm | not_checked
    summary: sealed("claim_check", "summary").notNull(),
    whatWasChecked: sealed("claim_check", "what_was_checked").notNull(),
    cannotProve: sealed("claim_check", "cannot_prove").notNull(),
    sourceUrl: text("source_url"),
    sourceTitle: text("source_title"),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("claim_check_claim_idx").on(t.claimId)],
);

/** Things that happened that aren't a quoted claim, such as a call that was cut short. */
export const caseEvent = pgTable(
  "case_event",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    occurredOn: sealed("case_event", "occurred_on"),
    text: sealed("case_event", "text").notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("case_event_case_idx").on(t.caseId)],
);

export const activity = pgTable(
  "activity",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    actorId: text("actor_id"),
    actorName: sealed("activity", "actor_name").notNull(),
    action: sealed("activity", "action").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("activity_case_idx").on(t.caseId)],
);

/* ---------- Rehearsal ---------- */

export type Persona = { believes: string[]; toldToSay: string[]; fears: string[]; callsThem: string };

export const rehearsal = pgTable(
  "rehearsal",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    createdBy: text("created_by").notNull(),
    difficulty: text("difficulty").notNull(),
    mode: text("mode").notNull().default("ai"), // old rehearsal table: no longer used, kept so no data is dropped
    persona: jsonb("persona").$type<Persona>().notNull(),
    parentId: text("parent_id"),
    branchedAtTurn: integer("branched_at_turn"),
    outcome: text("outcome").notNull().default("continuing"),
    rewrite: jsonb("rewrite").$type<{ turnIdx: number; original: string; rewritten: string; why: string } | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => [index("rehearsal_case_idx").on(t.caseId)],
);

export type TaggedMove = { move: string; quote: string };
export type EngineState = { trust: number; defensiveness: number; willingness_to_pause: number };

export const rehearsalTurn = pgTable(
  "rehearsal_turn",
  {
    id: text("id").primaryKey(),
    rehearsalId: text("rehearsal_id")
      .notNull()
      .references(() => rehearsal.id, { onDelete: "cascade" }),
    caseId: text("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    idx: integer("idx").notNull(),
    speaker: text("speaker").notNull(), // relative | person
    text: sealed("rehearsal_turn", "text").notNull(),
    moves: jsonb("moves").$type<TaggedMove[]>().notNull().default([]),
    stateAfter: jsonb("state_after").$type<EngineState>().notNull(),
    outcome: text("outcome").notNull().default("continuing"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("rehearsal_turn_r_idx").on(t.rehearsalId, t.idx)],
);

/* ---------- Share links, facts, circle ---------- */

/**
 * Single-purpose share links. Only a SHA-256 hash of the 256-bit token is stored.
 * Opening a link never changes anything; only a POST (button press) does.
 */
export const shareLink = pgTable(
  "share_link",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    purpose: text("purpose").notNull(), // people_check | check_together | circle_invite
    tokenHash: text("token_hash").notNull().unique(),
    createdBy: text("created_by").notNull(),
    askerName: sealed("share_link", "asker_name").notNull(),
    recipientName: sealed("share_link", "recipient_name").notNull(),
    question: sealed("share_link", "question"),
    claimId: text("claim_id"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    usedAt: timestamp("used_at", { withTimezone: true }),
    answer: text("answer"), // people_check: yes | no | call_me ; check_together: shared | call_only
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("share_link_case_idx").on(t.caseId)],
);

/** Structured facts from one account, used by the story-change check. Each carries an exact quote. */
export const accountFact = pgTable(
  "account_fact",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    accountId: text("account_id")
      .notNull()
      .references(() => storyAccount.id, { onDelete: "cascade" }),
    field: text("field").notNull(), // payee | amount | reason | organisation | how_met | secrecy_asked_by
    value: sealed("account_fact", "value").notNull(),
    quote: sealed("account_fact", "quote").notNull(),
  },
  (t) => [index("account_fact_case_idx").on(t.caseId)],
);

export const task = pgTable(
  "task",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    title: sealed("task", "title").notNull(),
    kind: text("kind").notNull().default("other"), // call_check | call_bank | talk | other
    claimId: text("claim_id"),
    assigneeUserId: text("assignee_user_id"),
    status: text("status").notNull().default("open"), // open | done
    /** "Call it yourself": who called, which number, where they found it, what was said. */
    callRecord: jsonb("call_record").$type<{ caller: string; number: string; foundWhere: string; whatWasSaid: string; result: "confirmed" | "denied" | "unclear" } | null>(),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("task_case_idx").on(t.caseId)],
);

export const note = pgTable(
  "note",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    authorId: text("author_id").notNull(),
    authorName: sealed("note", "author_name").notNull(),
    text: sealed("note", "text").notNull(),
    /** Private to the family unless marked shared. Shared notes may be shown to the person. */
    shared: boolean("shared").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("note_case_idx").on(t.caseId)],
);

/* ---------- Passkeys (Better Auth passkey plugin) ---------- */

export const passkey = pgTable(
  "passkey",
  {
    id: text("id").primaryKey(),
    name: text("name"),
    publicKey: text("public_key").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    credentialID: text("credential_id").notNull(),
    counter: integer("counter").notNull(),
    deviceType: text("device_type").notNull(),
    backedUp: boolean("backed_up").notNull(),
    transports: text("transports"),
    createdAt: timestamp("created_at", { withTimezone: true }),
    aaguid: text("aaguid"),
  },
  (t) => [index("passkey_user_idx").on(t.userId), index("passkey_cred_idx").on(t.credentialID)],
);

/* ---------- My people ---------- */

/**
 * A trusted person for the account holder. Active only once the holder has accepted
 * on their own device (`acceptedAt`). The holder can remove anyone at any time.
 */
export const trustedContact = pgTable(
  "trusted_contact",
  {
    id: text("id").primaryKey(),
    holderId: text("holder_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    contactId: text("contact_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** What the holder calls them. */
    contactName: text("contact_name").notNull(),
    /** What the contact calls the holder. */
    holderName: text("holder_name").notNull(),
    /** Who to ask first: lower goes first. */
    position: integer("position").notNull().default(0),
    /** "Tell [name] when a check says Stop". Off by default; only the holder can change it. */
    alertOnStop: boolean("alert_on_stop").notNull().default(false),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }).notNull(),
    /**
     * When the older person invited them, the connection waits until the older person
     * types the code the new contact sees, read out on a call the older person makes.
     * A forwarded or stolen link alone isn't enough. Null = not confirmed yet.
     */
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    /** The 6-digit code, encrypted (AES-256-GCM) so the new contact can see it again; cleared once confirmed. */
    confirmCodeHash: text("confirm_code_hash"),
    confirmTries: integer("confirm_tries").notNull().default(0),
    /** Who types the code: "holder" (they invited someone) or "contact" (a "lost access" invitation, where the trusted person checks it's really them). */
    confirmBy: text("confirm_by").notNull().default("holder"),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("trusted_holder_idx").on(t.holderId),
    index("trusted_contact_idx").on(t.contactId),
    uniqueIndex("trusted_pair_active_uq").on(t.holderId, t.contactId).where(sql`removed_at is null`),
  ],
);

/**
 * Invitation links. `contact_invite`: the holder asks someone to be their trusted person.
 * `holder_invite`: a relative offers to be someone's trusted person; nothing is active
 * until that person accepts on their own device. Only the token's hash is stored.
 */
export const peopleInvite = pgTable("people_invite", {
  id: text("id").primaryKey(),
  kind: text("kind").notNull(), // contact_invite | holder_invite | lost_access
  tokenHash: text("token_hash").notNull().unique(),
  createdBy: text("created_by")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  /** The inviter's name as they want the other person to see it. */
  fromName: text("from_name").notNull(),
  /** What the inviter calls the other person. */
  toName: text("to_name").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  usedBy: text("used_by"),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * "Ask someone I trust" and "Is it really you?". The checked message and its
 * reasons are stored encrypted (AES-256-GCM) and deleted after 30 days or on request.
 */
export const ask = pgTable(
  "ask",
  {
    id: text("id").primaryKey(),
    holderId: text("holder_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // check | is_it_you
    /** check: the result only (stop | check_first | nothing_found), for history and lock-screen-free summaries. */
    result: text("result"),
    /** Encrypted JSON: { text, view } for a check. Null for is_it_you. */
    payload: text("payload"),
    /** Whether the holder chose to send to everyone at once, or one at a time. */
    mode: text("mode").notNull().default("one_by_one"), // one_by_one | all
    /** When the official route was shown because nobody answered. */
    gaveUpAt: timestamp("gave_up_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ask_holder_idx").on(t.holderId)],
);

export const askTarget = pgTable(
  "ask_target",
  {
    id: text("id").primaryKey(),
    askId: text("ask_id")
      .notNull()
      .references(() => ask.id, { onDelete: "cascade" }),
    contactRowId: text("contact_row_id")
      .notNull()
      .references(() => trustedContact.id, { onDelete: "cascade" }),
    /** When this person was asked (null = queued, not asked yet). */
    askedAt: timestamp("asked_at", { withTimezone: true }),
    /** sent | failed | no_device */
    pushStatus: text("push_status"),
    answer: text("answer"), // looks_fine | dont | will_call | yes_me | not_me
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    /** This person asked to keep what was sent as a case. Only the older person can say yes, on their own device. */
    caseRequestedAt: timestamp("case_requested_at", { withTimezone: true }),
    caseAnswer: text("case_answer"), // yes | no
    caseAnsweredAt: timestamp("case_answered_at", { withTimezone: true }),
  },
  (t) => [index("ask_target_ask_idx").on(t.askId), index("ask_target_contact_idx").on(t.contactRowId)],
);

/** One row per device that agreed to notifications. Endpoint must be https on a known push service. */
export const pushSubscription = pgTable(
  "push_subscription",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastOkAt: timestamp("last_ok_at", { withTimezone: true }),
  },
  (t) => [index("push_user_idx").on(t.userId)],
);

/** History for signed-in holders: date, type and result only. Never the message. */
export const checkHistory = pgTable(
  "check_history",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // message | call | payment
    result: text("result").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("check_history_user_idx").on(t.userId)],
);

/** "Remind me in 1 hour / tomorrow morning". Only the time: never what the payment was. */
export const reminder = pgTable(
  "reminder",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("reminder_user_idx").on(t.userId)],
);

/** "Protect me" progress for signed-in people: which jobs are done. Shared with their people only if they turn it on. */
export const protectProgress = pgTable("protect_progress", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  data: text("data").notNull(), // { v, answers, jobs } — job states and phone/email type only
  shared: boolean("shared").notNull().default(false),
  checkIn: boolean("check_in").notNull().default(false),
  lastCheckInAt: timestamp("last_check_in_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** "Forward an email": each person's private random address on the Resend receiving domain. Replaceable. */
export const emailAddress = pgTable("email_address", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** The result of a forwarded email: never the email itself, its subject or who sent it. */
export const emailCheck = pgTable(
  "email_check",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    result: text("result").notNull(),
    /** HoldLine's own words for each reason (no quotes from the email). */
    reasons: jsonb("reasons").$type<string[]>().notNull(),
    /** Looked like a payment alert from a bank: asks "Did you mean to make this payment?". */
    paymentAlert: boolean("payment_alert").notNull().default(false),
    /** "yes" | "no" once answered. */
    meant: text("meant"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("email_check_user_idx").on(t.userId)],
);

/** Webhook deliveries already handled (Svix message ids), so a replayed request does nothing. */
export const webhookSeen = pgTable("webhook_seen", {
  id: text("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
