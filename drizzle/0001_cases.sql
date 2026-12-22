CREATE TABLE "activity" (
	"id" text PRIMARY KEY NOT NULL,
	"case_id" text NOT NULL,
	"actor_id" text,
	"actor_name" text NOT NULL,
	"action" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "case_event" (
	"id" text PRIMARY KEY NOT NULL,
	"case_id" text NOT NULL,
	"occurred_on" text,
	"text" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "case_member" (
	"case_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	"display_name" text NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "case_member_case_id_user_id_pk" PRIMARY KEY("case_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "case_org" (
	"id" text PRIMARY KEY NOT NULL,
	"case_id" text NOT NULL,
	"name" text NOT NULL,
	"org_type" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "case_person" (
	"id" text PRIMARY KEY NOT NULL,
	"case_id" text NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"description" text
);
--> statement-breakpoint
CREATE TABLE "case" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"person_name" text NOT NULL,
	"person_age" integer,
	"country" text,
	"is_sample" boolean DEFAULT false NOT NULL,
	"danger_to_life" boolean DEFAULT false NOT NULL,
	"money_moving_now" boolean DEFAULT false NOT NULL,
	"bank_contacted" text DEFAULT 'unknown' NOT NULL,
	"talk_practised_at" timestamp with time zone,
	"talk_had_at" timestamp with time zone,
	"gaps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "claim" (
	"id" text PRIMARY KEY NOT NULL,
	"case_id" text NOT NULL,
	"account_id" text NOT NULL,
	"quote" text NOT NULL,
	"summary" text NOT NULL,
	"said_by" text NOT NULL,
	"speaker_org_type" text DEFAULT 'unknown' NOT NULL,
	"speaker_org_name" text,
	"requested_action" text DEFAULT 'none' NOT NULL,
	"payment_method" text DEFAULT 'unknown' NOT NULL,
	"domains" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"named_person" text,
	"suggested_rule_id" text,
	"status" text DEFAULT 'not_checked' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "claim_check" (
	"id" text PRIMARY KEY NOT NULL,
	"case_id" text NOT NULL,
	"claim_id" text NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"summary" text NOT NULL,
	"what_was_checked" text NOT NULL,
	"cannot_prove" text NOT NULL,
	"source_url" text,
	"source_title" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment" (
	"id" text PRIMARY KEY NOT NULL,
	"case_id" text NOT NULL,
	"account_id" text,
	"status" text NOT NULL,
	"amount" text,
	"currency" text,
	"payee" text,
	"method" text,
	"date" text,
	"reason" text,
	"quote" text
);
--> statement-breakpoint
CREATE TABLE "story_account" (
	"id" text PRIMARY KEY NOT NULL,
	"case_id" text NOT NULL,
	"kind" text NOT NULL,
	"given_by" text NOT NULL,
	"given_to" text,
	"occurred_on" text,
	"text" text NOT NULL,
	"injection_warnings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"screenshot_count" integer DEFAULT 0 NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "activity" ADD CONSTRAINT "activity_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_event" ADD CONSTRAINT "case_event_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_member" ADD CONSTRAINT "case_member_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_member" ADD CONSTRAINT "case_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_org" ADD CONSTRAINT "case_org_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_person" ADD CONSTRAINT "case_person_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim" ADD CONSTRAINT "claim_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim" ADD CONSTRAINT "claim_account_id_story_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."story_account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_check" ADD CONSTRAINT "claim_check_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "claim_check" ADD CONSTRAINT "claim_check_claim_id_claim_id_fk" FOREIGN KEY ("claim_id") REFERENCES "public"."claim"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_account_id_story_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."story_account"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "story_account" ADD CONSTRAINT "story_account_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_case_idx" ON "activity" USING btree ("case_id");--> statement-breakpoint
CREATE INDEX "case_event_case_idx" ON "case_event" USING btree ("case_id");--> statement-breakpoint
CREATE INDEX "case_member_user_idx" ON "case_member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "case_org_case_idx" ON "case_org" USING btree ("case_id");--> statement-breakpoint
CREATE INDEX "case_person_case_idx" ON "case_person" USING btree ("case_id");--> statement-breakpoint
CREATE INDEX "claim_case_idx" ON "claim" USING btree ("case_id");--> statement-breakpoint
CREATE INDEX "claim_check_claim_idx" ON "claim_check" USING btree ("claim_id");--> statement-breakpoint
CREATE INDEX "payment_case_idx" ON "payment" USING btree ("case_id");--> statement-breakpoint
CREATE INDEX "story_account_case_idx" ON "story_account" USING btree ("case_id");