ALTER TABLE "trusted_contact" ADD COLUMN "confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "trusted_contact" ADD COLUMN "confirm_code_hash" text;--> statement-breakpoint
ALTER TABLE "trusted_contact" ADD COLUMN "confirm_tries" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "trusted_pair_active_uq" ON "trusted_contact" USING btree ("holder_id","contact_id") WHERE removed_at is null;--> statement-breakpoint
-- Connections made before confirmation codes existed count as confirmed.
UPDATE "trusted_contact" SET "confirmed_at" = "accepted_at" WHERE "confirmed_at" IS NULL;
