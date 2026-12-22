DROP INDEX "rehearsal_turn_r_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "rehearsal_turn_r_idx" ON "rehearsal_turn" USING btree ("rehearsal_id","idx");