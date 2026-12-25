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

export const users = mysqlTable('users', {
  id: varchar('id', { length: 36 }).primaryKey(),
  openId: varchar('open_id', { length: 128 }).notNull().unique(),
  email: varchar('email', { length: 255 }),
  name: varchar('name', { length: 64 }).notNull(),
  avatarColor: varchar('avatar_color', { length: 16 }).notNull(),
  teamRole: varchar('team_role', { length: 64 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
});

export const documents = mysqlTable(
  'documents',
  {
    id: varchar('id', { length: 36 }).primaryKey(),
    title: varchar('title', { length: 120 }).notNull().default('未命名流程图'),
    ownerId: varchar('owner_id', { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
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

export type UserRow = typeof users.$inferSelect;
export type DocumentRow = typeof documents.$inferSelect;
export type CommentThreadRow = typeof commentThreads.$inferSelect;
export type CommentMessageRow = typeof commentMessages.$inferSelect;
export type VersionSnapshotRow = typeof versionSnapshots.$inferSelect;
