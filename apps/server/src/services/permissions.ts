import { and, eq } from 'drizzle-orm';
import {
  resolveDocumentRole,
  type Actor,
  type EffectiveRole,
  type LinkPermission,
  type MemberRole,
} from '@looma/shared';
import { getDb } from '../db/index.js';
import { documentMembers, documents, type DocumentRow } from '../db/schema.js';

export async function getMemberRole(
  docId: string,
  userId: string,
): Promise<MemberRole | null> {
  const db = getDb();
  const row = await db.query.documentMembers.findFirst({
    where: and(
      eq(documentMembers.docId, docId),
      eq(documentMembers.userId, userId),
    ),
  });
  return (row?.role as MemberRole) ?? null;
}

export async function getDocumentAccess(
  docId: string,
  actor: Actor | null,
  shareToken?: string | null,
): Promise<{ doc: DocumentRow; role: EffectiveRole } | null> {
  const db = getDb();
  const doc = await db.query.documents.findFirst({
    where: eq(documents.id, docId),
  });
  if (!doc) return null;

  const memberRole =
    actor?.type === 'user' ? await getMemberRole(doc.id, actor.id) : null;

  const role = resolveDocumentRole(
    {
      ownerId: doc.ownerId,
      linkToken: doc.linkToken,
      linkPermission: doc.linkPermission as LinkPermission,
      allowGuest: doc.allowGuest,
      deletedAt: doc.deletedAt,
    },
    actor,
    memberRole,
    shareToken,
  );

  return { doc, role };
}
