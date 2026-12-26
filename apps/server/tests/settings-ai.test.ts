import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createApp } from '../src/app.js';
import { registerByEmail, sessionCookie } from './auth-helper.js';

describe('AI model settings API', () => {
  let app: FastifyInstance;
  let cookie = '';

  beforeAll(async () => {
    app = await createApp({
      enableFrontend: false,
      enableWebSocket: false,
      logger: false,
    });
    await app.ready();
    const user = await registerByEmail(app, `settings-${Date.now()}@example.com`);
    cookie = user.cookie;
  });

  afterAll(async () => {
    await app.close();
  });

  it('requires login, hides raw API keys, and enforces the two-model enable limit', async () => {
    const unauth = await app.inject({
      method: 'GET',
      url: '/api/settings/ai-models',
    });
    expect(unauth.statusCode).toBe(401);

    const createdIds: string[] = [];
    for (const name of ['主力 Gemini', '备用 DeepSeek', '备用 OpenAI']) {
      const created = await app.inject({
        method: 'POST',
        url: '/api/settings/ai-models',
        cookies: sessionCookie(cookie),
        payload: {
          name,
          provider: name.includes('DeepSeek')
            ? 'deepseek'
            : name.includes('OpenAI')
              ? 'openai'
              : 'gemini',
          apiBaseUrl: 'https://example.local/v1',
          modelId: 'demo-model',
          apiKey: `sk-secret-${name}`,
        },
      });
      expect(created.statusCode).toBe(201);
      expect(created.json().data.apiKeyMasked).toContain('****');
      expect(JSON.stringify(created.json())).not.toContain('sk-secret-');
      createdIds.push(created.json().data.id);
    }

    const enableFirst = await app.inject({
      method: 'POST',
      url: `/api/settings/ai-models/${createdIds[0]}/enable`,
      cookies: sessionCookie(cookie),
    });
    expect(enableFirst.statusCode).toBe(200);
    expect(enableFirst.json().data.role).toBe('primary');

    const enableSecond = await app.inject({
      method: 'POST',
      url: `/api/settings/ai-models/${createdIds[1]}/enable`,
      cookies: sessionCookie(cookie),
    });
    expect(enableSecond.statusCode).toBe(200);
    expect(enableSecond.json().data.role).toBe('backup');

    const enableThird = await app.inject({
      method: 'POST',
      url: `/api/settings/ai-models/${createdIds[2]}/enable`,
      cookies: sessionCookie(cookie),
    });
    expect(enableThird.statusCode).toBe(409);
    expect(enableThird.json().error.code).toBe('AI_MODEL_LIMIT');

    const promote = await app.inject({
      method: 'POST',
      url: `/api/settings/ai-models/${createdIds[1]}/primary`,
      cookies: sessionCookie(cookie),
    });
    expect(promote.statusCode).toBe(200);
    expect(promote.json().data.role).toBe('primary');

    const listed = await app.inject({
      method: 'GET',
      url: '/api/settings/ai-models',
      cookies: sessionCookie(cookie),
    });
    const roles = Object.fromEntries(
      listed.json().data.map((item: { id: string; role: string }) => [item.id, item.role]),
    );
    expect(roles[createdIds[1]]).toBe('primary');
    expect(roles[createdIds[0]]).toBe('backup');

    const status = await app.inject({
      method: 'GET',
      url: '/api/ai/status',
      cookies: sessionCookie(cookie),
    });
    expect(status.statusCode).toBe(200);
    expect(status.json().data.configured).toBe(true);

    const disabled = await app.inject({
      method: 'POST',
      url: `/api/settings/ai-models/${createdIds[0]}/disable`,
      cookies: sessionCookie(cookie),
    });
    expect(disabled.statusCode).toBe(200);

    await app.inject({
      method: 'POST',
      url: `/api/settings/ai-models/${createdIds[1]}/disable`,
      cookies: sessionCookie(cookie),
    });

    const statusOff = await app.inject({
      method: 'GET',
      url: '/api/ai/status',
      cookies: sessionCookie(cookie),
    });
    expect(statusOff.json().data.configured).toBe(false);
  });
});
