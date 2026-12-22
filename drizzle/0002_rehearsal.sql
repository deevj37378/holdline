CREATE TABLE "rehearsal" (
	"id" text PRIMARY KEY NOT NULL,
	"case_id" text NOT NULL,
	"created_by" text NOT NULL,
	"difficulty" text NOT NULL,
	"mode" text DEFAULT 'ai' NOT NULL,
	"persona" jsonb NOT NULL,
	"parent_id" text,
	"branched_at_turn" integer,
	"outcome" text DEFAULT 'continuing' NOT NULL,
	"rewrite" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "rehearsal_turn" (
	"id" text PRIMARY KEY NOT NULL,
	"rehearsal_id" text NOT NULL,
	"case_id" text NOT NULL,
	"idx" integer NOT NULL,
	"speaker" text NOT NULL,
	"text" text NOT NULL,
	"moves" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"state_after" jsonb NOT NULL,
	"outcome" text DEFAULT 'continuing' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "rehearsal" ADD CONSTRAINT "rehearsal_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rehearsal_turn" ADD CONSTRAINT "rehearsal_turn_rehearsal_id_rehearsal_id_fk" FOREIGN KEY ("rehearsal_id") REFERENCES "public"."rehearsal"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rehearsal_turn" ADD CONSTRAINT "rehearsal_turn_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rehearsal_case_idx" ON "rehearsal" USING btree ("case_id");--> statement-breakpoint
CREATE INDEX "rehearsal_turn_r_idx" ON "rehearsal_turn" USING btree ("rehearsal_id","idx");