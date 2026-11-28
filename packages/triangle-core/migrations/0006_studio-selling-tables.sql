CREATE TABLE `artwork_variants` (
	`id` text PRIMARY KEY NOT NULL,
	`roll_id` text NOT NULL,
	`label` text DEFAULT '' NOT NULL,
	`pixel_width` integer NOT NULL,
	`pixel_height` integer NOT NULL,
	`aspect_ratio` text DEFAULT '' NOT NULL,
	`print_size` text DEFAULT '' NOT NULL,
	`dpi` integer,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`roll_id`) REFERENCES `rolls`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `artwork_variants_roll` ON `artwork_variants` (`roll_id`);--> statement-breakpoint
CREATE TABLE `collection_rolls` (
	`collection_id` text NOT NULL,
	`roll_id` text NOT NULL,
	PRIMARY KEY(`collection_id`, `roll_id`),
	FOREIGN KEY (`collection_id`) REFERENCES `collections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`roll_id`) REFERENCES `rolls`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `collection_rolls_roll` ON `collection_rolls` (`roll_id`);--> statement-breakpoint
CREATE TABLE `collections` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `collections_name_unique` ON `collections` (`name`);--> statement-breakpoint
CREATE TABLE `offer_rolls` (
	`offer_id` text NOT NULL,
	`roll_id` text NOT NULL,
	PRIMARY KEY(`offer_id`, `roll_id`),
	FOREIGN KEY (`offer_id`) REFERENCES `offers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`roll_id`) REFERENCES `rolls`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `offer_rolls_roll` ON `offer_rolls` (`roll_id`);--> statement-breakpoint
CREATE TABLE `offers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`format` text DEFAULT 'digital' NOT NULL,
	`license` text DEFAULT 'personal' NOT NULL,
	`size_set` text DEFAULT '[]' NOT NULL,
	`compliance_status` text,
	`base_price_cents` integer,
	`currency` text DEFAULT 'usd' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `offers_name_unique` ON `offers` (`name`);--> statement-breakpoint
CREATE TABLE `publications` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`channel` text NOT NULL,
	`url` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`published_at` text,
	`price_cents` integer,
	`fees_cents` integer,
	`net_cents` integer,
	`visits` integer DEFAULT 0 NOT NULL,
	`favorites` integer DEFAULT 0 NOT NULL,
	`orders` integer DEFAULT 0 NOT NULL,
	`clicks` integer DEFAULT 0 NOT NULL,
	`referral_tag` text,
	`renews_at` text,
	`notes` text,
	`roll_id` text,
	`offer_id` text,
	`target_offer_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`roll_id`) REFERENCES `rolls`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`offer_id`) REFERENCES `offers`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_offer_id`) REFERENCES `offers`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `publications_roll` ON `publications` (`roll_id`);--> statement-breakpoint
CREATE INDEX `publications_offer` ON `publications` (`offer_id`);--> statement-breakpoint
CREATE INDEX `publications_target_offer` ON `publications` (`target_offer_id`);--> statement-breakpoint
CREATE INDEX `publications_channel` ON `publications` (`channel`);--> statement-breakpoint
ALTER TABLE `rolls` ADD `curation_notes` text DEFAULT '' NOT NULL;