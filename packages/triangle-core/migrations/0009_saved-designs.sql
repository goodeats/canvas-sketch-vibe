CREATE TABLE `saved_designs` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`body` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `saved_designs_kind_name` ON `saved_designs` (`kind`,`name`);--> statement-breakpoint
CREATE TABLE `saved_design_links` (
	`saved_design_id` text NOT NULL,
	`recipe_id` text NOT NULL,
	`layer_index` integer NOT NULL,
	PRIMARY KEY(`recipe_id`, `layer_index`),
	FOREIGN KEY (`saved_design_id`) REFERENCES `saved_designs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `saved_design_links_design` ON `saved_design_links` (`saved_design_id`);
