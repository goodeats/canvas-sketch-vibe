CREATE TABLE `roll_shares` (
	`slug` text PRIMARY KEY NOT NULL,
	`roll_id` text NOT NULL,
	`include_recipe` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`roll_id`) REFERENCES `rolls`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `roll_shares_roll` ON `roll_shares` (`roll_id`);