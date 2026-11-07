CREATE TABLE `oauth_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`state` text NOT NULL,
	`code_verifier` text NOT NULL,
	`next_path` text NOT NULL,
	`expiration_date` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `oauth_attempts_state_unique` ON `oauth_attempts` (`state`);--> statement-breakpoint
CREATE INDEX `oauth_attempts_expiration` ON `oauth_attempts` (`expiration_date`);