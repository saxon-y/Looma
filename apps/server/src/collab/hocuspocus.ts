import crypto from 'node:crypto';
import { Database } from '@hocuspocus/extension-database';
import { Hocuspocus } from '@hocuspocus/server';
import { and, asc, eq } from 'drizzle-orm';
import * as Y from 'yjs';
import {
  hasMinRole,
  ROLE_WEIGHT,
  type Actor,
  type EffectiveRole,
  type RoomStatelessEvent,
  autoSnapshotLabel,
  systemString,
  DEFAULT_LOCALE,
  type AppLocale,
} from '@looma/shared';
import { resolveActorFromRaw } from '../auth/index.js';
import { getDb } from '../db/index.js';
import { documents, versionSnapshots } from '../db/schema.js';
import { getDocumentAccess } from '../services/permissions.js';
import {
  applyDiagramToYDoc,
  buildThumbnailSvgFromYDoc,
  readDiagramFromYDoc,
  REMOTE_RESTORE_ORIGIN,
} from './crdt-helpers.js';

interface CollabConnectionContext {
  actor: Actor | null;
  role: EffectiveRole;
  shareToken: string | null;
}

const AUTO_SNAPSHOT_INTERVAL_MS = 15 * 60 * 1000;
const MAX_AUTO_SNAPSHOTS_PER_DOC = 50;
const lastSnapshotByDoc = new Map<string, number>();

async function maybeCreateAutoSnapshot(
  docId: string,
  stateBuffer: Buffer,
  actor: Actor | null,
): Promise<void> {
  const now = Date.now();
  const prev = lastSnapshotByDoc.get(docId) ?? 0;
  if (now - prev < AUTO_SNAPSHOT_INTERVAL_MS) return;
  lastSnapshotByDoc.set(docId, now);

  const db = getDb();
  await db.insert(versionSnapshots).values({
    id: crypto.randomUUID(),
    docId,
    label: autoSnapshotLabel(DEFAULT_LOCALE, new Date(now)),
    isAuto: true,
    crdtState: stateBuffer,
    createdBy: actor?.id ?? null,
    createdByName: actor?.name ?? systemString(DEFAULT_LOCALE, 'systemAutoSave'),
  });

  // Prune auto snapshots exceeding retention cap
  const autos = await db
    .select({ id: versionSnapshots.id })
    .from(versionSnapshots)
    .where(
      and(
        eq(versionSnapshots.docId, docId),
        eq(versionSnapshots.isAuto, true),
      ),
    )
    .orderBy(asc(versionSnapshots.createdAt));

  if (autos.length > MAX_AUTO_SNAPSHOTS_PER_DOC) {
    const excess = autos.slice(0, autos.length - MAX_AUTO_SNAPSHOTS_PER_DOC);
    for (const row of excess) {
      await db.delete(versionSnapshots).where(eq(versionSnapshots.id, row.id));
    }
  }
}

export function createHocuspocusServer(): Hocuspocus {
  return new Hocuspocus({
    debounce: 2000,
    maxDebounce: 10_000,
    quiet: true,
    async onAuthenticate(data) {
      let authToken: string | undefined;
      let shareToken: string | null = null;

      if (data.token) {
        try {
          const parsed = JSON.parse(data.token) as {
            authToken?: string;
            shareToken?: string | null;
          };
          authToken = parsed.authToken || undefined;
          shareToken = parsed.shareToken ?? null;
        } catch {
          authToken = data.token;
        }
      }

      if (!shareToken && data.requestParameters.has('shareToken')) {
        shareToken = data.requestParameters.get('shareToken');
      }

      const cookieHeader =
        typeof data.requestHeaders.cookie === 'string'
          ? data.requestHeaders.cookie
          : undefined;
      const authHeader =
        typeof data.requestHeaders.authorization === 'string'
          ? data.requestHeaders.authorization
          : undefined;

      const actor = await resolveActorFromRaw(cookieHeader, authHeader, authToken);
      const access = await getDocumentAccess(data.documentName, actor, shareToken);

      if (!access || access.role === 'none') {
        throw new Error('FORBIDDEN');
      }

      if (!hasMinRole(access.role, 'editor')) {
        data.connectionConfig.readOnly = true;
      }

      const ctx: CollabConnectionContext = {
        actor,
        role: access.role,
        shareToken,
      };
      return ctx;
    },
    extensions: [
      new Database({
        async fetch({ documentName }) {
          const db = getDb();
          const doc = await db.query.documents.findFirst({
            where: eq(documents.id, documentName),
            columns: { crdtState: true },
          });
          if (!doc?.crdtState || doc.crdtState.length === 0) {
            return null;
          }
          return new Uint8Array(doc.crdtState);
        },
        async store({ documentName, state, document, context }) {
          const db = getDb();
          const stateBuffer = Buffer.from(state);
          const thumbnailSvg = buildThumbnailSvgFromYDoc(document);

          await db
            .update(documents)
            .set({
              crdtState: stateBuffer,
              thumbnailSvg,
              updatedAt: new Date(),
            })
            .where(eq(documents.id, documentName));

          const ctx = context as CollabConnectionContext | undefined;
          await maybeCreateAutoSnapshot(
            documentName,
            stateBuffer,
            ctx?.actor ?? null,
          ).catch((err) => {
            console.error('Auto snapshot error:', err);
          });
        },
      }),
    ],
  });
}

let singletonHocuspocus: Hocuspocus | null = null;

export function getHocuspocus(): Hocuspocus {
  if (!singletonHocuspocus) {
    singletonHocuspocus = createHocuspocusServer();
  }
  return singletonHocuspocus;
}

export function broadcastRoomEvent(
  docId: string,
  event: RoomStatelessEvent,
): void {
  const hp = getHocuspocus();
  const roomDoc = hp.documents.get(docId);
  if (!roomDoc) return;
  try {
    roomDoc.broadcastStateless(JSON.stringify(event));
  } catch (err) {
    console.error('Failed to broadcast room event:', err);
  }
}

export async function enforceRoomPermissions(docId: string): Promise<void> {
  const hp = getHocuspocus();
  const roomDoc = hp.documents.get(docId);
  if (!roomDoc) return;

  for (const [, conn] of roomDoc.connections) {
    const connection = conn.connection;
    const ctx = connection.context as CollabConnectionContext | undefined;
    const access = await getDocumentAccess(
      docId,
      ctx?.actor ?? null,
      ctx?.shareToken ?? null,
    );
    const newRole: EffectiveRole = access?.role ?? 'none';
    const oldRole: EffectiveRole = ctx?.role ?? 'none';

    if (newRole === 'none') {
      try {
        connection.sendStateless(JSON.stringify({ type: 'permission.revoked' }));
      } catch {
        // ignore send errors on closing socket
      }
      setTimeout(() => {
        try {
          connection.close({ code: 4403, reason: 'Permission revoked' });
        } catch {
          // ignore
        }
      }, 80);
      continue;
    }

    if (newRole !== oldRole) {
      connection.readOnly = !hasMinRole(newRole, 'editor');
      if (ctx) ctx.role = newRole;
      if (ROLE_WEIGHT[newRole] !== ROLE_WEIGHT[oldRole]) {
        try {
          connection.sendStateless(
            JSON.stringify({ type: 'permission.changed', role: newRole }),
          );
        } catch {
          // ignore
        }
      }
    }
  }
}

export async function getLiveOrStoredCrdtState(
  docId: string,
): Promise<Buffer | null> {
  const hp = getHocuspocus();
  const roomDoc = hp.documents.get(docId);
  if (roomDoc) {
    return Buffer.from(Y.encodeStateAsUpdate(roomDoc));
  }
  const db = getDb();
  const doc = await db.query.documents.findFirst({
    where: eq(documents.id, docId),
    columns: { crdtState: true },
  });
  return doc?.crdtState ?? null;
}

export async function restoreVersionToLiveRoom(
  docId: string,
  targetCrdtState: Buffer,
  actor: Actor,
  locale: AppLocale = DEFAULT_LOCALE,
): Promise<void> {
  const db = getDb();

  // 1. Auto-backup current state before restore
  const currentBlob = await getLiveOrStoredCrdtState(docId);
  if (currentBlob && currentBlob.length > 0) {
    await db.insert(versionSnapshots).values({
      id: crypto.randomUUID(),
      docId,
      label: systemString(locale, 'restoreBackup'),
      isAuto: false,
      crdtState: currentBlob,
      createdBy: actor.id,
      createdByName: actor.name,
    });
  }

  // 2. Decode target snapshot into temporary Y.Doc
  const tempDoc = new Y.Doc();
  if (targetCrdtState.length > 0) {
    Y.applyUpdate(tempDoc, new Uint8Array(targetCrdtState));
  }
  const { nodes, edges } = readDiagramFromYDoc(tempDoc);

  // 3. Apply causal diff onto live room via Hocuspocus direct connection
  const hp = getHocuspocus();
  const direct = await hp.openDirectConnection(docId, {
    actor,
    role: 'editor',
    shareToken: null,
  });

  try {
    await direct.transact((liveDoc) => {
      applyDiagramToYDoc(liveDoc, nodes, edges, REMOTE_RESTORE_ORIGIN);
    });
    const encoded = Buffer.from(Y.encodeStateAsUpdate(direct.document!));
    const thumbnailSvg = buildThumbnailSvgFromYDoc(direct.document!);
    await db
      .update(documents)
      .set({
        crdtState: encoded,
        thumbnailSvg,
        updatedAt: new Date(),
      })
      .where(eq(documents.id, docId));
  } finally {
    await direct.disconnect();
  }
}
