CREATE TABLE `organization_invites` (
	`id` varchar(36) NOT NULL,
	`org_id` varchar(36) NOT NULL,
	`email` varchar(255) NOT NULL,
	`role` varchar(16) NOT NULL DEFAULT 'member',
	`token` varchar(48) NOT NULL,
	`invited_by` varchar(36) NOT NULL,
	`expires_at` timestamp NOT NULL,
	`accepted_at` timestamp,
	`accepted_by` varchar(36),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `organization_invites_id` PRIMARY KEY(`id`),
	CONSTRAINT `organization_invites_token_unique` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `organization_members` (
	`org_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`role` varchar(16) NOT NULL,
	`status` varchar(16) NOT NULL DEFAULT 'active',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `organization_members_org_id_user_id_pk` PRIMARY KEY(`org_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` varchar(36) NOT NULL,
	`name` varchar(80) NOT NULL,
	`slug` varchar(80) NOT NULL,
	`owner_user_id` varchar(36) NOT NULL,
	`status` varchar(16) NOT NULL DEFAULT 'active',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `organizations_id` PRIMARY KEY(`id`),
	CONSTRAINT `organizations_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `quota_accounts` (
	`id` varchar(36) NOT NULL,
	`subject_type` varchar(16) NOT NULL,
	`subject_id` varchar(36) NOT NULL,
	`metric` varchar(32) NOT NULL,
	`used` int NOT NULL DEFAULT 0,
	`limit_value` int,
	`period_key` varchar(16) NOT NULL DEFAULT 'lifetime',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `quota_accounts_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_quota_accounts_subject_metric` UNIQUE(`subject_type`,`subject_id`,`metric`,`period_key`)
);
--> statement-breakpoint
CREATE TABLE `quota_ledger` (
	`id` varchar(36) NOT NULL,
	`subject_type` varchar(16) NOT NULL,
	`subject_id` varchar(36) NOT NULL,
	`actor_user_id` varchar(36) NOT NULL,
	`workspace_type` varchar(16) NOT NULL,
	`workspace_id` varchar(36) NOT NULL,
	`metric` varchar(32) NOT NULL,
	`amount` int NOT NULL DEFAULT 1,
	`ref_type` varchar(32),
	`ref_id` varchar(64),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `quota_ledger_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `subscriptions` (
	`id` varchar(36) NOT NULL,
	`subject_type` varchar(16) NOT NULL,
	`subject_id` varchar(36) NOT NULL,
	`plan` varchar(16) NOT NULL,
	`status` varchar(16) NOT NULL DEFAULT 'active',
	`seat_limit` int,
	`period_start` timestamp,
	`period_end` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `subscriptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_subscriptions_subject` UNIQUE(`subject_type`,`subject_id`)
);
--> statement-breakpoint
ALTER TABLE `documents` ADD `workspace_type` varchar(16) DEFAULT 'personal' NOT NULL;--> statement-breakpoint
ALTER TABLE `documents` ADD `workspace_id` varchar(36) DEFAULT '' NOT NULL;--> statement-breakpoint
UPDATE `documents` SET `workspace_id` = `owner_id` WHERE `workspace_id` = '';--> statement-breakpoint
ALTER TABLE `users` ADD `personal_plan` varchar(16) DEFAULT 'free' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `personal_plan_status` varchar(16) DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `personal_plan_period_end` timestamp;--> statement-breakpoint
ALTER TABLE `organization_invites` ADD CONSTRAINT `organization_invites_org_id_organizations_id_fk` FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `organization_invites` ADD CONSTRAINT `organization_invites_invited_by_users_id_fk` FOREIGN KEY (`invited_by`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `organization_members` ADD CONSTRAINT `organization_members_org_id_organizations_id_fk` FOREIGN KEY (`org_id`) REFERENCES `organizations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `organization_members` ADD CONSTRAINT `organization_members_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `organizations` ADD CONSTRAINT `organizations_owner_user_id_users_id_fk` FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_org_invites_org_email` ON `organization_invites` (`org_id`,`email`);--> statement-breakpoint
CREATE INDEX `idx_org_invites_email` ON `organization_invites` (`email`);--> statement-breakpoint
CREATE INDEX `idx_org_members_user` ON `organization_members` (`user_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_organizations_owner` ON `organizations` (`owner_user_id`);--> statement-breakpoint
CREATE INDEX `idx_quota_ledger_subject_created` ON `quota_ledger` (`subject_type`,`subject_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_quota_ledger_actor_created` ON `quota_ledger` (`actor_user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_subscriptions_status` ON `subscriptions` (`status`);--> statement-breakpoint
CREATE INDEX `idx_documents_workspace_active` ON `documents` (`workspace_type`,`workspace_id`,`deleted_at`,`updated_at`);