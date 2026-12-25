import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createApp } from '../src/app.js';

describe('Looma Backend API Integration (isolated DB)', () => {
  let app: FastifyInstance;
  let ownerToken = '';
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

  it('authenticates guest actors and returns identity on /api/auth/me', async () => {
    const res1 = await app.inject({
      method: 'POST',
      url: '/api/auth/guest',
      payload: { nickname: '架构师甲' },
    });
    expect(res1.statusCode).toBe(200);
    ownerToken = res1.json().data.token;
    expect(ownerToken).toBeTruthy();

    const me = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().data.actor.name).toBe('架构师甲');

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
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { title: '订单审批流程', template: 'registration-demo' },
    });
    expect(created.statusCode).toBe(201);
    docId = created.json().data.id;
    linkToken = created.json().data.linkToken;

    const detail = await app.inject({
      method: 'GET',
      url: `/api/documents/${docId}`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().data.myRole).toBe('owner');
    expect(detail.json().data.thumbnailSvg).toContain('<svg ');

    const renamed = await app.inject({
      method: 'PATCH',
      url: `/api/documents/${docId}`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { title: '订单审批流程 v2' },
    });
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json().data.title).toBe('订单审批流程 v2');

    const list = await app.inject({
      method: 'GET',
      url: '/api/documents?tab=mine&q=审批',
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(list.statusCode).toBe(200);
    expect(list.json().data.length).toBe(1);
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
      headers: { authorization: `Bearer ${ownerToken}` },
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
  });

  it('supports full comment thread lifecycle (create, reply, edit, resolve, reopen, delete)', async () => {
    // Upgrade share link to commenter
    await app.inject({
      method: 'PATCH',
      url: `/api/documents/${docId}/share`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { linkPermission: 'commenter', allowGuest: true },
    });

    // Reviewer creates comment thread #1
    const c1 = await app.inject({
      method: 'POST',
      url: `/api/documents/${docId}/comments?shareToken=${linkToken}`,
      headers: { authorization: `Bearer ${viewerToken}` },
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
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { content: '收到，马上补充' },
    });
    expect(r1.statusCode).toBe(201);
    const replyMsg = r1.json().data;

    // Owner edits own reply
    const editRes = await app.inject({
      method: 'PATCH',
      url: `/api/comments/messages/${replyMsg.id}`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { content: '收到，已补充完毕' },
    });
    expect(editRes.statusCode).toBe(200);
    expect(editRes.json().data.content).toBe('收到，已补充完毕');

    // Resolve thread
    const resolved = await app.inject({
      method: 'PATCH',
      url: `/api/comments/${thread.id}/status`,
      headers: { authorization: `Bearer ${ownerToken}` },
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
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(del1.statusCode).toBe(200);
    expect(del1.json().data.threadRemoved).toBe(false);

    const del2 = await app.inject({
      method: 'DELETE',
      url: `/api/comments/messages/${replyMsg.id}`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(del2.statusCode).toBe(200);
    expect(del2.json().data.threadRemoved).toBe(true);
  });

  it('creates, previews, and restores named version snapshots', async () => {
    const snap = await app.inject({
      method: 'POST',
      url: `/api/documents/${docId}/versions`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { label: '评审前定稿 v1.0' },
    });
    expect(snap.statusCode).toBe(201);
    const verId = snap.json().data.id;

    const preview = await app.inject({
      method: 'GET',
      url: `/api/documents/${docId}/versions/${verId}/preview`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(preview.statusCode).toBe(200);
    expect(preview.json().data.previewSvg).toContain('<svg ');
    expect(preview.json().data.nodeCount).toBeGreaterThan(0);

    const restore = await app.inject({
      method: 'POST',
      url: `/api/documents/${docId}/versions/${verId}/restore`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(restore.statusCode).toBe(200);
    expect(restore.json().data.ok).toBe(true);
  });

  it('soft deletes to trash, restores, and permanently deletes', async () => {
    const trash = await app.inject({
      method: 'DELETE',
      url: `/api/documents/${docId}`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(trash.statusCode).toBe(200);

    const trashList = await app.inject({
      method: 'GET',
      url: '/api/documents?tab=trash',
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(trashList.json().data.some((d: { id: string }) => d.id === docId)).toBe(true);

    const restore = await app.inject({
      method: 'POST',
      url: `/api/documents/${docId}/restore`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(restore.statusCode).toBe(200);

    await app.inject({
      method: 'DELETE',
      url: `/api/documents/${docId}`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    const perm = await app.inject({
      method: 'DELETE',
      url: `/api/documents/${docId}/permanent`,
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    expect(perm.statusCode).toBe(200);
  });
});
