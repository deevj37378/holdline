ALTER TABLE "ask_target" ADD COLUMN "case_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ask_target" ADD COLUMN "case_answer" text;--> statement-breakpoint
ALTER TABLE "ask_target" ADD COLUMN "case_answered_at" timestamp with time zone;