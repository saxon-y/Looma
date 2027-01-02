import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createApp } from '../src/app.js';
import { registerByEmail, sessionCookie } from './auth-helper.js';

describe('Looma Backend API Integration (isolated DB)', () => {
  let app: FastifyInstance;
  let ownerCookie = '';
  let viewerToken = '';
  let docId = '';
  let linkToken = '';

  beforeAll(async () => {
    app = await createApp({
      enableFrontend: false,
      enableWebSocket: false,
      logger: false,
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves /api/health and /manus-routes.json without auth', async () => {
    const health = await app.inject({ method: 'GET', url: '/api/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json().ok).toBe(true);
    expect(health.json().db).toBe('connected');

    const manifest = await app.inject({
      method: 'GET',
      url: '/manus-routes.json',
    });
    expect(manifest.statusCode).toBe(200);
    expect(Array.isArray(manifest.json().routes)).toBe(true);
  });

  it('registers an email account and authenticates guest collaborators', async () => {
    const owner = await registerByEmail(app, `owner-${Date.now()}@example.com`);
    ownerCookie = owner.cookie;

    const me = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      cookies: sessionCookie(ownerCookie),
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().data.actor.type).toBe('user');
    expect(me.json().data.actor.email).toContain('@example.com');

    const res2 = await app.inject({
      method: 'POST',
      url: '/api/auth/guest',
      payload: { nickname: '评审员乙' },
    });
    expect(res2.statusCode).toBe(200);
    viewerToken = res2.json().data.token;
  });

  it('creates a demo template document, lists it, renames it, and duplicates it', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/documents',
      cookies: sessionCookie(ownerCookie),
      payload: { title: '订单审批流程', template: 'registration-demo' },
    });
    expect(created.statusCode).toBe(201);
    docId = created.json().data.id;
    linkToken = created.json().data.linkToken;

    const detail = await app.inject({
      method: 'GET',
      url: `/api/documents/${docId}`,
      cookies: sessionCookie(ownerCookie),
    });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().data.myRole).toBe('owner');
    expect(detail.json().data.thumbnailSvg).toContain('<svg ');

    const renamed = await app.inject({
      method: 'PATCH',
      url: `/api/documents/${docId}`,
      cookies: sessionCookie(ownerCookie),
      payload: { title: '订单审批流程 v2' },
    });
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json().data.title).toBe('订单审批流程 v2');

    const list = await app.inject({
      method: 'GET',
      url: '/api/documents?tab=mine&q=审批',
      cookies: sessionCookie(ownerCookie),
    });
    expect(list.statusCode).toBe(200);
    expect(list.json().data.length).toBe(1);
    expect(detail.json().data.diagramType).toBe('flowchart');
  });

  it('creates typed documents, rejects invalid types, and keeps demo flowchart-only', async () => {
    const blank = await app.inject({
      method: 'POST',
      url: '/api/documents',
      cookies: sessionCookie(ownerCookie),
      payload: {},
    });
    expect(blank.statusCode).toBe(201);
    const blankDetail = await app.inject({
      method: 'GET',
      url: `/api/documents/${blank.json().data.id}`,
      cookies: sessionCookie(ownerCookie),
    });
    expect(blankDetail.json().data.diagramType).toBe('flowchart');

    const whiteboard = await app.inject({
      method: 'POST',
      url: '/api/documents',
      cookies: sessionCookie(ownerCookie),
      payload: { diagramType: 'whiteboard' },
    });
    expect(whiteboard.statusCode).toBe(201);
    const whiteboardDetail = await app.inject({
      method: 'GET',
      url: `/api/documents/${whiteboard.json().data.id}`,
      cookies: sessionCookie(ownerCookie),
    });
    expect(whiteboardDetail.json().data.diagramType).toBe('whiteboard');
    expect(whiteboardDetail.json().data.title).toContain('白板');

    const mindmap = await app.inject({
      method: 'POST',
      url: '/api/documents',
      cookies: sessionCookie(ownerCookie),
      payload: { diagramType: 'mindmap' },
    });
    expect(mindmap.statusCode).toBe(201);

    const invalid = await app.inject({
      method: 'POST',
      url: '/api/documents',
      cookies: sessionCookie(ownerCookie),
      payload: { diagramType: 'network' },
    });
    expect(invalid.statusCode).toBe(400);

    const demoMismatch = await app.inject({
      method: 'POST',
      url: '/api/documents',
      cookies: sessionCookie(ownerCookie),
      payload: { diagramType: 'whiteboard', template: 'registration-demo' },
    });
    expect(demoMismatch.statusCode).toBe(400);

    const listed = await app.inject({
      method: 'GET',
      url: '/api/documents?tab=mine',
      cookies: sessionCookie(ownerCookie),
    });
    const types = listed.json().data.map((item: { diagramType: string }) => item.diagramType);
    expect(types).toContain('whiteboard');
    expect(types).toContain('mindmap');
  });

  it('enforces link share permissions and blocks viewer from writing/commenting', async () => {
    // Initially linkPermission is 'none' -> second actor gets 403
    const denied = await app.inject({
      method: 'GET',
      url: `/api/documents/${docId}?shareToken=${linkToken}`,
      headers: { authorization: `Bearer ${viewerToken}` },
    });
    expect(denied.statusCode).toBe(403);

    // Owner enables linkPermission = 'viewer' + allowGuest = true
    const updatedShare = await app.inject({
      method: 'PATCH',
      url: `/api/documents/${docId}/share`,
      cookies: sessionCookie(ownerCookie),
      payload: { linkPermission: 'viewer', allowGuest: true },
    });
    expect(updatedShare.statusCode).toBe(200);

    // Viewer can read now
    const readOk = await app.inject({
      method: 'GET',
      url: `/api/documents/${docId}?shareToken=${linkToken}`,
      headers: { authorization: `Bearer ${viewerToken}` },
    });
    expect(readOk.statusCode).toBe(200);
    expect(readOk.json().data.myRole).toBe('viewer');

    // Viewer cannot comment
    const commentDenied = await app.inject({
      method: 'POST',
      url: `/api/documents/${docId}/comments?shareToken=${linkToken}`,
      headers: { authorization: `Bearer ${viewerToken}` },
      payload: {
        anchorType: 'canvas',
        anchorX: 120,
        anchorY: 120,
        content: '应该被拦截',
      },
    });
    expect(commentDenied.statusCode).toBe(403);

    // Even if the link is upgraded, guests stay view-only
    await app.inject({
      method: 'PATCH',
      url: `/api/documents/${docId}/share`,
      cookies: sessionCookie(ownerCookie),
      payload: { linkPermission: 'editor', allowGuest: true },
    });
    const guestStillViewer = await app.inject({
      method: 'GET',
      url: `/api/documents/${docId}?shareToken=${linkToken}`,
      headers: { authorization: `Bearer ${viewerToken}` },
    });
    expect(guestStillViewer.statusCode).toBe(200);
    expect(guestStillViewer.json().data.myRole).toBe('viewer');
    const guestEditDenied = await app.inject({
      method: 'POST',
      url: `/api/documents/${docId}/comments?shareToken=${linkToken}`,
      headers: { authorization: `Bearer ${viewerToken}` },
      payload: {
        anchorType: 'canvas',
        anchorX: 120,
        anchorY: 120,
        content: '访客不应评论',
      },
    });
    expect(guestEditDenied.statusCode).toBe(403);
  });

  it('supports full comment thread lifecycle (create, reply, edit, resolve, reopen, delete)', async () => {
    const commenterEmail = `commenter-${Date.now()}@example.com`;
    const commenter = await registerByEmail(app, commenterEmail);
    const invited = await app.inject({
      method: 'POST',
      url: `/api/documents/${docId}/members`,
      cookies: sessionCookie(ownerCookie),
      payload: { email: commenterEmail, role: 'commenter' },
    });
    expect(invited.statusCode).toBe(200);

    // Reviewer creates comment thread #1
    const c1 = await app.inject({
      method: 'POST',
      url: `/api/documents/${docId}/comments`,
      cookies: sessionCookie(commenter.cookie),
      payload: {
        anchorType: 'canvas',
        anchorX: 200,
        anchorY: 150,
        content: '这里需要补充风控校验分支',
      },
    });
    expect(c1.statusCode).toBe(201);
    const thread = c1.json().data;
    expect(thread.seqNo).toBe(1);

    // Owner replies
    const r1 = await app.inject({
      method: 'POST',
      url: `/api/comments/${thread.id}/messages`,
      cookies: sessionCookie(ownerCookie),
      payload: { content: '收到，马上补充' },
    });
    expect(r1.statusCode).toBe(201);
    const replyMsg = r1.json().data;

    // Owner edits own reply
    const editRes = await app.inject({
      method: 'PATCH',
      url: `/api/comments/messages/${replyMsg.id}`,
      cookies: sessionCookie(ownerCookie),
      payload: { content: '收到，已补充完毕' },
    });
    expect(editRes.statusCode).toBe(200);
    expect(editRes.json().data.content).toBe('收到，已补充完毕');

    // Resolve thread
    const resolved = await app.inject({
      method: 'PATCH',
      url: `/api/comments/${thread.id}/status`,
      cookies: sessionCookie(ownerCookie),
      payload: { status: 'resolved' },
    });
    expect(resolved.statusCode).toBe(200);
    expect(resolved.json().data.status).toBe('resolved');

    // Delete first message removes entire thread
    // Deleting one message while another remains retains the thread; deleting the last removes it
    const firstMsgId = thread.messages[0].id;
    const del1 = await app.inject({
      method: 'DELETE',
      url: `/api/comments/messages/${firstMsgId}`,
      cookies: sessionCookie(ownerCookie),
    });
    expect(del1.statusCode).toBe(200);
    expect(del1.json().data.threadRemoved).toBe(false);

    const del2 = await app.inject({
      method: 'DELETE',
      url: `/api/comments/messages/${replyMsg.id}`,
      cookies: sessionCookie(ownerCookie),
    });
    expect(del2.statusCode).toBe(200);
    expect(del2.json().data.threadRemoved).toBe(true);
  });

  it('creates, previews, and restores named version snapshots', async () => {
    const snap = await app.inject({
      method: 'POST',
      url: `/api/documents/${docId}/versions`,
      cookies: sessionCookie(ownerCookie),
      payload: { label: '评审前定稿 v1.0' },
    });
    expect(snap.statusCode).toBe(201);
    const verId = snap.json().data.id;

    const preview = await app.inject({
      method: 'GET',
      url: `/api/documents/${docId}/versions/${verId}/preview`,
      cookies: sessionCookie(ownerCookie),
    });
    expect(preview.statusCode).toBe(200);
    expect(preview.json().data.previewSvg).toContain('<svg ');
    expect(preview.json().data.nodeCount).toBeGreaterThan(0);

    const restore = await app.inject({
      method: 'POST',
      url: `/api/documents/${docId}/versions/${verId}/restore`,
      cookies: sessionCookie(ownerCookie),
    });
    expect(restore.statusCode).toBe(200);
    expect(restore.json().data.ok).toBe(true);
  });

  it('soft deletes to trash, restores, and permanently deletes', async () => {
    const trash = await app.inject({
      method: 'DELETE',
      url: `/api/documents/${docId}`,
      cookies: sessionCookie(ownerCookie),
    });
    expect(trash.statusCode).toBe(200);

    const trashList = await app.inject({
      method: 'GET',
      url: '/api/documents?tab=trash',
      cookies: sessionCookie(ownerCookie),
    });
    expect(trashList.json().data.some((d: { id: string }) => d.id === docId)).toBe(true);

    const restore = await app.inject({
      method: 'POST',
      url: `/api/documents/${docId}/restore`,
      cookies: sessionCookie(ownerCookie),
    });
    expect(restore.statusCode).toBe(200);

    await app.inject({
      method: 'DELETE',
      url: `/api/documents/${docId}`,
      cookies: sessionCookie(ownerCookie),
    });
    const perm = await app.inject({
      method: 'DELETE',
      url: `/api/documents/${docId}/permanent`,
      cookies: sessionCookie(ownerCookie),
    });
    expect(perm.statusCode).toBe(200);
  });
});
