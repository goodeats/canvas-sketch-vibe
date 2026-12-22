CREATE TABLE `batches` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`base_recipe_id` text,
	`base_revision` integer,
	`spec_json` text NOT NULL,
	`source` text NOT NULL,
	`agent` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`base_recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `batches_created_at` ON `batches` (`created_at`);--> statement-breakpoint
ALTER TABLE `rolls` ADD `batch_id` text REFERENCES batches(id);--> statement-breakpoint
ALTER TABLE `rolls` ADD `param_diff_json` text;--> statement-breakpoint
ALTER TABLE `rolls` ADD `triage_status` text;--> statement-breakpoint
CREATE INDEX `rolls_batch_id` ON `rolls` (`batch_id`);--> statement-breakpoint
CREATE INDEX `rolls_triage_status` ON `rolls` (`triage_status`);
--> statement-breakpoint
CREATE TRIGGER protect_linked_rolls BEFORE UPDATE OF triage_status ON rolls
WHEN NEW.triage_status = 'rejected' AND (
  EXISTS (SELECT 1 FROM collection_rolls WHERE roll_id = NEW.id)
  OR EXISTS (SELECT 1 FROM offer_rolls WHERE roll_id = NEW.id)
  OR EXISTS (SELECT 1 FROM publications WHERE roll_id = NEW.id)
)
BEGIN
  SELECT RAISE(ABORT, 'Cannot reject a roll linked to a collection, offer or publication');
END;
