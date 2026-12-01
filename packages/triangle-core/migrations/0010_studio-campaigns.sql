CREATE TABLE `campaigns` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`hypothesis` text NOT NULL,
	`offer_id` text NOT NULL,
	`metric_label` text NOT NULL,
	`start_date` text,
	`end_date` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`winner_variant_id` text,
	`notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`offer_id`) REFERENCES `offers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `campaigns_name_unique` ON `campaigns` (`name`);--> statement-breakpoint
CREATE INDEX `campaigns_offer` ON `campaigns` (`offer_id`);--> statement-breakpoint
CREATE INDEX `campaigns_status` ON `campaigns` (`status`);--> statement-breakpoint
CREATE TABLE `campaign_variants` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`angle_name` text NOT NULL,
	`channel` text,
	`positioning` text,
	`headline` text,
	`body` text,
	`cta_label` text,
	`crop_mockup_notes` text,
	`featured_roll_id` text,
	`artwork_variant_id` text,
	`start_date` text,
	`end_date` text,
	`metric_value` real,
	`result` text DEFAULT 'pending' NOT NULL,
	`landing_slug` text,
	`landing_published` integer DEFAULT false NOT NULL,
	`storefront_url` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`campaign_id`) REFERENCES `campaigns`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`featured_roll_id`) REFERENCES `rolls`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`artwork_variant_id`) REFERENCES `artwork_variants`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `campaign_variants_campaign` ON `campaign_variants` (`campaign_id`);--> statement-breakpoint
CREATE INDEX `campaign_variants_featured_roll` ON `campaign_variants` (`featured_roll_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `campaign_variants_landing_slug` ON `campaign_variants` (`landing_slug`);--> statement-breakpoint
CREATE TABLE `campaign_variant_publications` (
	`variant_id` text NOT NULL,
	`publication_id` text NOT NULL,
	PRIMARY KEY(`variant_id`, `publication_id`),
	FOREIGN KEY (`variant_id`) REFERENCES `campaign_variants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`publication_id`) REFERENCES `publications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `campaign_variant_publications_publication` ON `campaign_variant_publications` (`publication_id`);
