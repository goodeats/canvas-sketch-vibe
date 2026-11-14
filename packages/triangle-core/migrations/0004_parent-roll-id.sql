ALTER TABLE `rolls` ADD `parent_roll_id` text REFERENCES `rolls`(`id`) ON DELETE restrict;--> statement-breakpoint
CREATE INDEX `rolls_parent_roll_id` ON `rolls` (`parent_roll_id`);