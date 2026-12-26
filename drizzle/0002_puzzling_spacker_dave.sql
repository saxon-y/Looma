CREATE TABLE `ai_models` (
	`id` varchar(36) NOT NULL,
	`name` varchar(80) NOT NULL,
	`provider` varchar(32) NOT NULL,
	`api_base_url` varchar(500) NOT NULL,
	`api_key_encrypted` text NOT NULL,
	`model_id` varchar(120) NOT NULL,
	`enabled` boolean NOT NULL DEFAULT false,
	`role` varchar(16) NOT NULL DEFAULT 'none',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `ai_models_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `idx_ai_models_enabled_role` ON `ai_models` (`enabled`,`role`);