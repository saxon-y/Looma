import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createApp } from '../src/app.js';
import { registerByEmail, sessionCookie } from './auth-helper.js';

describe('organization workspace foundation', () => {
  let app: FastifyInstance;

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

  it('keeps personal documents separate after creating an organization and inviting a member', async () => {
    const ownerEmail = `org-owner-${Date.now()}@example.com`;
    const memberEmail = `org-member-${Date.now()}@example.com`;
    const owner = await registerByEmail(app, ownerEmail);
    const member = await registerByEmail(app, memberEmail);

    const personalDoc = await app.inject({
      method: 'POST',
      url: '/api/documents',
      cookies: sessionCookie(owner.cookie),
      payload: { title: '个人流程图' },
    });
    expect(personalDoc.statusCode).toBe(201);

    const createdOrg = await app.inject({
      method: 'POST',
      url: '/api/organizations',
      cookies: sessionCookie(owner.cookie),
      payload: { name: '北辰设计' },
    });
    expect(createdOrg.statusCode).toBe(201);
    const orgId = createdOrg.json().data.id as string;

    const invite = await app.inject({
      method: 'POST',
      url: `/api/organizations/${orgId}/invites`,
      cookies: sessionCookie(owner.cookie),
      payload: { email: memberEmail, role: 'member' },
    });
    expect(invite.statusCode).toBe(201);
    const token = invite.json().data.token as string;

    const accepted = await app.inject({
      method: 'POST',
      url: `/api/invites/${token}/accept`,
      cookies: sessionCookie(member.cookie),
    });
    expect(accepted.statusCode).toBe(200);

    const orgDoc = await app.inject({
      method: 'POST',
      url: '/api/documents',
      cookies: sessionCookie(owner.cookie),
      payload: {
        title: '企业流程图',
        workspaceType: 'organization',
        workspaceId: orgId,
      },
    });
    expect(orgDoc.statusCode).toBe(201);
    const orgDocId = orgDoc.json().data.id as string;

    const personalList = await app.inject({
      method: 'GET',
      url: '/api/documents?tab=mine',
      cookies: sessionCookie(owner.cookie),
    });
    expect(personalList.json().data.map((item: { title: string }) => item.title)).toContain(
      '个人流程图',
    );
    expect(
      personalList.json().data.map((item: { title: string }) => item.title),
    ).not.toContain('企业流程图');

    const orgList = await app.inject({
      method: 'GET',
      url: `/api/documents?tab=all&workspaceType=organization&workspaceId=${orgId}`,
      cookies: sessionCookie(member.cookie),
    });
    expect(orgList.statusCode).toBe(200);
    expect(orgList.json().data.map((item: { id: string }) => item.id)).toContain(orgDocId);

    const memberOpen = await app.inject({
      method: 'GET',
      url: `/api/documents/${orgDocId}`,
      cookies: sessionCookie(member.cookie),
    });
    expect(memberOpen.statusCode).toBe(200);
    expect(memberOpen.json().data.myRole).toBe('viewer');
    expect(memberOpen.json().data.workspaceType).toBe('organization');

    const workspaces = await app.inject({
      method: 'GET',
      url: '/api/workspaces',
      cookies: sessionCookie(member.cookie),
    });
    expect(workspaces.statusCode).toBe(200);
    expect(workspaces.json().data.billing.personalPlan).toBe('free');
    expect(
      workspaces.json().data.workspaces.some(
        (item: { type: string; id: string }) =>
          item.type === 'organization' && item.id === orgId,
      ),
    ).toBe(true);

    const detail = await app.inject({
      method: 'GET',
      url: `/api/organizations/${orgId}`,
      cookies: sessionCookie(owner.cookie),
    });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().data.seatUsed).toBe(2);
    expect(detail.json().data.seatLimit).toBeNull();
    const documentsQuota = detail
      .json()
      .data.quotas.find((item: { metric: string }) => item.metric === 'documents');
    expect(documentsQuota.used).toBeGreaterThanOrEqual(1);
    expect(documentsQuota.limit).toBeNull();
  });
});
