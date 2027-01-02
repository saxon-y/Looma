import {
  boolean,
  customType,
  double,
  index,
  int,
  json,
  mediumtext,
  mysqlTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';

const longblob = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'longblob';
  },
  toDriver(value: Buffer) {
    return value;
  },
  fromDriver(value: unknown) {
    if (Buffer.isBuffer(value)) return value;
    if (value instanceof Uint8Array) return Buffer.from(value);
    if (typeof value === 'string') return Buffer.from(value, 'binary');
    return Buffer.alloc(0);
  },
});

export const users = mysqlTable(
  'users',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    openId: varchar('open_id', { length: 128 }).notNull().unique(),
    email: varchar('email', { length: 255 }),
    passwordHash: varchar('password_hash', { length: 255 }),
    googleSub: varchar('google_sub', { length: 128 }),
    name: varchar('name', { length: 64 }).notNull(),
    avatarColor: varchar('avatar_color', { length: 16 }).notNull(),
    teamRole: varchar('team_role', { length: 64 }),
    personalPlan: varchar('personal_plan', { length: 16 }).notNull().default('free'),
    personalPlanStatus: varchar('personal_plan_status', { length: 16 })
      .notNull()
      .default('active'),
    personalPlanPeriodEnd: timestamp('personal_plan_period_end'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (t) => [
    uniqueIndex('users_email_unique').on(t.email),
    uniqueIndex('users_google_sub_unique').on(t.googleSub),
  ],
);

export const sessions = mysqlTable(
  'sessions',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_sessions_user').on(t.userId)],
);

export const captchaChallenges = mysqlTable('captcha_challenges', {
  id: varchar('id', { length: 36 }).primaryKey(),
  answerHash: varchar('answer_hash', { length: 64 }).notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  consumedAt: timestamp('consumed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const emailOtps = mysqlTable(
  'email_otps',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    email: varchar('email', { length: 255 }).notNull(),
    codeHash: varchar('code_hash', { length: 64 }).notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    consumedAt: timestamp('consumed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_email_otps_email_created').on(t.email, t.createdAt)],
);

export const emailOtpGuards = mysqlTable('email_otp_guards', {
  email: varchar('email', { length: 255 }).primaryKey(),
  failedCount: int('failed_count').notNull().default(0),
  lockedUntil: timestamp('locked_until'),
  lastSentAt: timestamp('last_sent_at'),
});

export const documents = mysqlTable(
  'documents',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    title: varchar('title', { length: 120 }).notNull().default('未命名流程图'),
    diagramType: varchar('diagram_type', { length: 24 }).notNull().default('flowchart'),
    ownerId: varchar('owner_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workspaceType: varchar('workspace_type', { length: 16 })
      .notNull()
      .default('personal'), // personal | organization
    workspaceId: varchar('workspace_id', { length: 36 }).notNull().default(''),
    linkToken: varchar('link_token', { length: 32 }).notNull().unique(),
    linkPermission: varchar('link_permission', { length: 16 })
      .notNull()
      .default('none'), // none | viewer | commenter | editor
    allowGuest: boolean('allow_guest').notNull().default(true),
    thumbnailSvg: mediumtext('thumbnail_svg'),
    crdtState: longblob('crdt_state'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
    deletedAt: timestamp('deleted_at'),
  },
  (t) => [
    index('idx_documents_owner_active').on(t.ownerId, t.deletedAt, t.updatedAt),
    index('idx_documents_workspace_active').on(
      t.workspaceType,
      t.workspaceId,
      t.deletedAt,
      t.updatedAt,
    ),
  ],
);

export const documentMembers = mysqlTable(
  'document_members',
  {
    docId: varchar('doc_id', { length: 36 })
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: varchar('role', { length: 16 }).notNull(), // viewer | commenter | editor
    invitedAt: timestamp('invited_at').defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.docId, t.userId] }),
    index('idx_doc_members_user').on(t.userId),
  ],
);

export const commentThreads = mysqlTable(
  'comment_threads',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    docId: varchar('doc_id', { length: 36 })
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    seqNo: int('seq_no').notNull(),
    anchorType: varchar('anchor_type', { length: 16 }).notNull(), // node | canvas
    targetNodeId: varchar('target_node_id', { length: 64 }),
    anchorX: double('anchor_x').notNull().default(0),
    anchorY: double('anchor_y').notNull().default(0),
    status: varchar('status', { length: 16 }).notNull().default('open'), // open | resolved
    resolvedBy: varchar('resolved_by', { length: 64 }),
    resolvedAt: timestamp('resolved_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_comment_doc_seq').on(t.docId, t.seqNo),
    index('idx_comment_doc_status').on(t.docId, t.status, t.updatedAt),
  ],
);

export const commentMessages = mysqlTable(
  'comment_messages',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    threadId: varchar('thread_id', { length: 36 })
      .notNull()
      .references(() => commentThreads.id, { onDelete: 'cascade' }),
    authorId: varchar('author_id', { length: 64 }).notNull(),
    authorName: varchar('author_name', { length: 64 }).notNull(),
    authorColor: varchar('author_color', { length: 16 }).notNull(),
    content: text('content').notNull(),
    mentions: json('mentions').$type<string[]>().notNull(),
    editedAt: timestamp('edited_at'),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_msg_thread_created').on(t.threadId, t.createdAt)],
);

export const aiModels = mysqlTable(
  'ai_models',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    name: varchar('name', { length: 80 }).notNull(),
    provider: varchar('provider', { length: 32 }).notNull(),
    apiBaseUrl: varchar('api_base_url', { length: 500 }).notNull(),
    apiKeyEncrypted: text('api_key_encrypted').notNull(),
    modelId: varchar('model_id', { length: 120 }).notNull(),
    enabled: boolean('enabled').notNull().default(false),
    role: varchar('role', { length: 16 }).notNull().default('none'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (t) => [
    index('idx_ai_models_enabled_role').on(t.enabled, t.role),
  ],
);

export const versionSnapshots = mysqlTable(
  'version_snapshots',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    docId: varchar('doc_id', { length: 36 })
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    label: varchar('label', { length: 120 }).notNull(),
    isAuto: boolean('is_auto').notNull().default(false),
    crdtState: longblob('crdt_state').notNull(),
    createdBy: varchar('created_by', { length: 64 }),
    createdByName: varchar('created_by_name', { length: 64 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('idx_snapshot_doc_created').on(t.docId, t.createdAt)],
);

export const organizations = mysqlTable(
  'organizations',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    name: varchar('name', { length: 80 }).notNull(),
    slug: varchar('slug', { length: 80 }).notNull().unique(),
    ownerUserId: varchar('owner_user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: varchar('status', { length: 16 }).notNull().default('active'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (t) => [index('idx_organizations_owner').on(t.ownerUserId)],
);

export const organizationMembers = mysqlTable(
  'organization_members',
  {
    orgId: varchar('org_id', { length: 36 })
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: varchar('role', { length: 16 }).notNull(), // owner | admin | member
    status: varchar('status', { length: 16 }).notNull().default('active'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.orgId, t.userId] }),
    index('idx_org_members_user').on(t.userId, t.status),
  ],
);

export const organizationInvites = mysqlTable(
  'organization_invites',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    orgId: varchar('org_id', { length: 36 })
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    email: varchar('email', { length: 255 }).notNull(),
    role: varchar('role', { length: 16 }).notNull().default('member'),
    token: varchar('token', { length: 48 }).notNull().unique(),
    invitedBy: varchar('invited_by', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at').notNull(),
    acceptedAt: timestamp('accepted_at'),
    acceptedBy: varchar('accepted_by', { length: 36 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_org_invites_org_email').on(t.orgId, t.email),
    index('idx_org_invites_email').on(t.email),
  ],
);

export const subscriptions = mysqlTable(
  'subscriptions',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    subjectType: varchar('subject_type', { length: 16 }).notNull(), // user | organization
    subjectId: varchar('subject_id', { length: 36 }).notNull(),
    plan: varchar('plan', { length: 16 }).notNull(), // pro | enterprise
    status: varchar('status', { length: 16 }).notNull().default('active'),
    seatLimit: int('seat_limit'),
    periodStart: timestamp('period_start'),
    periodEnd: timestamp('period_end'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_subscriptions_subject').on(t.subjectType, t.subjectId),
    index('idx_subscriptions_status').on(t.status),
  ],
);

export const quotaAccounts = mysqlTable(
  'quota_accounts',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    subjectType: varchar('subject_type', { length: 16 }).notNull(),
    subjectId: varchar('subject_id', { length: 36 }).notNull(),
    metric: varchar('metric', { length: 32 }).notNull(),
    used: int('used').notNull().default(0),
    limitValue: int('limit_value'),
    periodKey: varchar('period_key', { length: 16 }).notNull().default('lifetime'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (t) => [
    uniqueIndex('uq_quota_accounts_subject_metric').on(
      t.subjectType,
      t.subjectId,
      t.metric,
      t.periodKey,
    ),
  ],
);

export const quotaLedger = mysqlTable(
  'quota_ledger',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    subjectType: varchar('subject_type', { length: 16 }).notNull(),
    subjectId: varchar('subject_id', { length: 36 }).notNull(),
    actorUserId: varchar('actor_user_id', { length: 36 }).notNull(),
    workspaceType: varchar('workspace_type', { length: 16 }).notNull(),
    workspaceId: varchar('workspace_id', { length: 36 }).notNull(),
    metric: varchar('metric', { length: 32 }).notNull(),
    amount: int('amount').notNull().default(1),
    refType: varchar('ref_type', { length: 32 }),
    refId: varchar('ref_id', { length: 64 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_quota_ledger_subject_created').on(
      t.subjectType,
      t.subjectId,
      t.createdAt,
    ),
    index('idx_quota_ledger_actor_created').on(t.actorUserId, t.createdAt),
  ],
);

export type UserRow = typeof users.$inferSelect;
export type DocumentRow = typeof documents.$inferSelect;
export type CommentThreadRow = typeof commentThreads.$inferSelect;
export type CommentMessageRow = typeof commentMessages.$inferSelect;
export type VersionSnapshotRow = typeof versionSnapshots.$inferSelect;
export type AiModelRow = typeof aiModels.$inferSelect;
export type OrganizationRow = typeof organizations.$inferSelect;
export type OrganizationMemberRow = typeof organizationMembers.$inferSelect;
export type OrganizationInviteRow = typeof organizationInvites.$inferSelect;
export type SubscriptionRow = typeof subscriptions.$inferSelect;
export type QuotaAccountRow = typeof quotaAccounts.$inferSelect;
