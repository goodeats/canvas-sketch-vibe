CREATE TABLE `recipe_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`recipe_id` text NOT NULL,
	`revision` integer NOT NULL,
	`recipe_json` text NOT NULL,
	`schema_version` integer GENERATED ALWAYS AS (json_extract(recipe_json, '$.schemaVersion')) STORED,
	`canvas_width` integer GENERATED ALWAYS AS (json_extract(recipe_json, '$.canvas.width')) VIRTUAL,
	`canvas_height` integer GENERATED ALWAYS AS (json_extract(recipe_json, '$.canvas.height')) VIRTUAL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recipe_revisions_recipe_revision` ON `recipe_revisions` (`recipe_id`,`revision`);--> statement-breakpoint
CREATE TABLE `recipes` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recipes_name_unique` ON `recipes` (`name`);--> statement-breakpoint
CREATE TABLE `rolls` (
	`id` text PRIMARY KEY NOT NULL,
	`revision_id` text NOT NULL,
	`seed` text NOT NULL,
	`engine_version` text NOT NULL,
	`item_count` integer NOT NULL,
	`starred` integer DEFAULT false NOT NULL,
	`png` blob NOT NULL,
	`png_width` integer NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`revision_id`) REFERENCES `recipe_revisions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `rolls_revision` ON `rolls` (`revision_id`);--> statement-breakpoint
CREATE INDEX `rolls_starred` ON `rolls` (`starred`);