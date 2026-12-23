CREATE TABLE "protect_progress" (
	"user_id" text PRIMARY KEY NOT NULL,
	"data" text NOT NULL,
	"shared" boolean DEFAULT false NOT NULL,
	"check_in" boolean DEFAULT false NOT NULL,
	"last_check_in_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "protect_progress" ADD CONSTRAINT "protect_progress_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;