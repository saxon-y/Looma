CREATE TABLE `comment_messages` (
	`id` varchar(36) NOT NULL,
	`thread_id` varchar(36) NOT NULL,
	`author_id` varchar(64) NOT NULL,
	`author_name` varchar(64) NOT NULL,
	`author_color` varchar(16) NOT NULL,
	`content` text NOT NULL,
	`mentions` json NOT NULL,
	`edited_at` timestamp,
	`deleted_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `comment_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `comment_threads` (
	`id` varchar(36) NOT NULL,
	`doc_id` varchar(36) NOT NULL,
	`seq_no` int NOT NULL,
	`anchor_type` varchar(16) NOT NULL,
	`target_node_id` varchar(64),
	`anchor_x` double NOT NULL DEFAULT 0,
	`anchor_y` double NOT NULL DEFAULT 0,
	`status` varchar(16) NOT NULL DEFAULT 'open',
	`resolved_by` varchar(64),
	`resolved_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `comment_threads_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_comment_doc_seq` UNIQUE(`doc_id`,`seq_no`)
);
--> statement-breakpoint
CREATE TABLE `document_members` (
	`doc_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`role` varchar(16) NOT NULL,
	`invited_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `document_members_doc_id_user_id_pk` PRIMARY KEY(`doc_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `documents` (
	`id` varchar(36) NOT NULL,
	`title` varchar(120) NOT NULL DEFAULT '未命名流程图',
	`owner_id` varchar(36) NOT NULL,
	`link_token` varchar(32) NOT NULL,
	`link_permission` varchar(16) NOT NULL DEFAULT 'none',
	`allow_guest` boolean NOT NULL DEFAULT true,
	`thumbnail_svg` mediumtext,
	`crdt_state` longblob,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`deleted_at` timestamp,
	CONSTRAINT `documents_id` PRIMARY KEY(`id`),
	CONSTRAINT `documents_link_token_unique` UNIQUE(`link_token`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(36) NOT NULL,
	`open_id` varchar(128) NOT NULL,
	`email` varchar(255),
	`name` varchar(64) NOT NULL,
	`avatar_color` varchar(16) NOT NULL,
	`team_role` varchar(64),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_open_id_unique` UNIQUE(`open_id`)
);
--> statement-breakpoint
CREATE TABLE `version_snapshots` (
	`id` varchar(36) NOT NULL,
	`doc_id` varchar(36) NOT NULL,
	`label` varchar(120) NOT NULL,
	`is_auto` boolean NOT NULL DEFAULT false,
	`crdt_state` longblob NOT NULL,
	`created_by` varchar(64),
	`created_by_name` varchar(64) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `version_snapshots_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `comment_messages` ADD CONSTRAINT `comment_messages_thread_id_comment_threads_id_fk` FOREIGN KEY (`thread_id`) REFERENCES `comment_threads`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `comment_threads` ADD CONSTRAINT `comment_threads_doc_id_documents_id_fk` FOREIGN KEY (`doc_id`) REFERENCES `documents`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `document_members` ADD CONSTRAINT `document_members_doc_id_documents_id_fk` FOREIGN KEY (`doc_id`) REFERENCES `documents`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `document_members` ADD CONSTRAINT `document_members_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `documents` ADD CONSTRAINT `documents_owner_id_users_id_fk` FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `version_snapshots` ADD CONSTRAINT `version_snapshots_doc_id_documents_id_fk` FOREIGN KEY (`doc_id`) REFERENCES `documents`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_msg_thread_created` ON `comment_messages` (`thread_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_comment_doc_status` ON `comment_threads` (`doc_id`,`status`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_doc_members_user` ON `document_members` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_documents_owner_active` ON `documents` (`owner_id`,`deleted_at`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_snapshot_doc_created` ON `version_snapshots` (`doc_id`,`created_at`);